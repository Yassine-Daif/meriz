# Co-édition : tenue en charge

Mesures du 29 novembre 2026, avant et après l'allègement de la présence (étape A de la suite 2.1).

## Le banc

`scripts/collab-load.mjs` ouvre N participants sur un même document. Chaque participant est un vrai fournisseur de co-édition (`createCollabProvider` et `createModelDoc`, chargés par Vite), branché sur pusher-js comme l'application.

- Reverb **local** uniquement. Le script refuse tout autre hôte.
- Aucun compte, aucune base, aucun appel à l'API. Le script signe lui-même l'autorisation du canal de présence avec le secret du banc.
- Scénario : 20 % des participants bougent leur curseur avec des pauses, l'un d'eux tire une liaison, un autre renomme une entité toutes les 2 s, les autres restent immobiles. Un dernier arrive en cours de route.

```sh
# Dans meriz-api : un Reverb local, avec les identifiants du banc.
REVERB_APP_KEY=benchkey REVERB_APP_SECRET=benchsecret REVERB_APP_ID=bench \
REVERB_SCALING_ENABLED=false php -d memory_limit=512M artisan reverb:start --host=127.0.0.1 --port=8199

# Dans meriz :
npm run bench:collab -- --clients 30 --seconds 20 --reverb-pid <pid de Reverb>
```

Ne pas lancer Reverb avec `--debug` : la journalisation de chaque message épuise la mémoire de PHP en quelques secondes à 30 participants.

Les mesures viennent d'un poste Windows, avec tous les participants dans un seul processus Node. Les valeurs absolues dépendent de la machine. Ce qui compte, c'est l'écart entre avant et après.

## Résultats (20 s par mesure)

« Reçus » : messages que Reverb a renvoyés aux participants. Chaque message envoyé part chez tous les autres.

| Participants | Reçus/s avant | Reçus/s après | Latence p95 d'une modification, avant → après | Arrivée d'un participant, avant → après | Processeur de Reverb, avant → après |
| --- | --- | --- | --- | --- | --- |
| 5 | 259 | 39 | 21 → 20 ms | 350 Ko → 73 Ko | 4 → 1 % |
| 10 | 1 160 | 105 | 27 → 20 ms | 1,4 Mo → 131 Ko | 5 → 2 % |
| 20 | 4 891 | 335 | 42 → 22 ms | 5,7 Mo → 550 Ko | 16 → 3 % |
| 30 | 17 998 | 796 | 933 → 26 ms | 12,4 Mo → 1,1 Mo | 28 → 5 % |
| 50 | 41 174 | 2 205 | 16 339 → 32 ms | échec → 3,6 Mo | 43 → 4 % |

Avant, à 50 participants, les modifications mettaient plus de dix secondes à arriver, et le dernier arrivant ne se synchronisait pas.

## Ce qui a changé

1. **La présence ne part que si elle change.** Avant, chaque onglet republiait son curseur 15 fois par seconde, même immobile. Le renouvellement automatique de la présence Yjs (toutes les 15 s) suffit à dire « toujours là ».
2. **Une cadence qui baisse avec le nombre de présents** : 15 envois par seconde jusqu'à 4, puis 5 au plus vers 12 (`src/model/presenceRate.ts`).
3. **Les curseurs distants glissent** entre deux positions reçues, avec un léger retard d'affichage, comme dans un jeu en réseau (`src/canvas/presenceSmoothing.ts`). Une cadence plus basse ne fait donc pas sauter le curseur. En mouvement réduit, le curseur se pose directement sur la dernière position.
4. **L'éditeur relit les autres une fois par image**, au lieu d'une fois par message reçu.
5. **Un arrivant reçoit une seule réponse.** Avant, chaque présent lui renvoyait tout le document, et chacun répondait aussi aux réponses des autres. Désormais, la demande porte `from`, la réponse porte `to`, et la première réponse vue fait taire les autres. Un ancien client ignore ces champs et répond comme avant.

Le format des messages ne change pas : un client 2.0.4 et un nouveau client travaillent ensemble sur le même document.
