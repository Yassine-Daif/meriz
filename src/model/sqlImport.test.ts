import { describe, expect, it } from 'vitest'
import { parseSqlSchema, readSqlType } from './sqlImport'

describe('lecture d’un script SQL', () => {
  it('lit un script MySQL avec backticks, moteur, auto-incrément, index et commentaires', () => {
    const schema = parseSqlSchema(`
      -- Base de la boutique
      SET NAMES utf8mb4;
      DROP TABLE IF EXISTS \`commande\`;
      /* tables */
      CREATE TABLE IF NOT EXISTS \`client\` (
        \`id\` INT(11) UNSIGNED NOT NULL AUTO_INCREMENT,
        \`nom\` VARCHAR(80) NOT NULL DEFAULT 'sans nom; vraiment',
        \`actif\` TINYINT(1) NOT NULL DEFAULT 1, # booléen MySQL
        \`cree\` DATETIME(3) NULL,
        PRIMARY KEY (\`id\`),
        UNIQUE KEY \`uq_nom\` (\`nom\`),
        KEY \`idx_cree\` (\`cree\`)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
      CREATE TABLE \`commande\` (
        \`numero\` INT NOT NULL,
        \`client_id\` INT UNSIGNED,
        \`statut\` ENUM('ouverte','close') NOT NULL,
        PRIMARY KEY (\`numero\`),
        CONSTRAINT \`fk_cmd_client\` FOREIGN KEY (\`client_id\`) REFERENCES \`client\` (\`id\`) ON DELETE CASCADE
      ) ENGINE=InnoDB;
      INSERT INTO \`client\` VALUES (1, 'a;b', 1, NULL);
    `)
    expect(schema.dialect).toBe('mysql')
    expect(schema.tables.map((table) => table.name)).toEqual(['client', 'commande'])
    const [client, commande] = schema.tables
    expect(client!.primaryKey).toEqual(['id'])
    expect(client!.uniques).toEqual([['nom']])
    expect(client!.columns.map((column) => [column.name, column.spec?.name, column.notNull])).toEqual([
      ['id', 'INT', true], ['nom', 'VARCHAR', true], ['actif', 'BOOLEAN', true], ['cree', 'DATETIME', false],
    ])
    expect(client!.columns[0]!.autoIncrement).toBe(true)
    expect(client!.columns[1]!.spec?.length).toBe(80)
    expect(commande!.foreignKeys).toEqual([{ columns: ['client_id'], table: 'client', refColumns: ['id'] }])
    expect(commande!.columns[2]!.spec).toEqual({ name: 'ENUM', values: ['ouverte', 'close'] })
    expect(schema.notes).toEqual([{ kind: 'ignored', statements: ['SET', 'DROP TABLE', 'INSERT'] }])
  })

  it('lit un script PostgreSQL avec SERIAL, guillemets, schéma et contraintes nommées', () => {
    const schema = parseSqlSchema(`
      CREATE TABLE public."Ville" (
        "code" SERIAL PRIMARY KEY,
        "nom" CHARACTER VARYING(60) NOT NULL,
        "fondee" TIMESTAMP WITHOUT TIME ZONE
      );
      CREATE TABLE "Personne" (
        "id" BIGINT GENERATED ALWAYS AS IDENTITY,
        "ville" INTEGER NOT NULL,
        "solde" NUMERIC(8, 3) DEFAULT 0::numeric,
        CONSTRAINT "pk_personne" PRIMARY KEY ("id"),
        CONSTRAINT "fk_personne_ville" FOREIGN KEY ("ville") REFERENCES public."Ville" ("code"),
        CHECK ("solde" >= 0)
      );
      ALTER TABLE ONLY "Personne" ADD CONSTRAINT "uq_ville" UNIQUE ("ville"), ADD COLUMN "x" TEXT;
    `)
    expect(schema.dialect).toBe('postgresql')
    const [ville, personne] = schema.tables
    expect(ville!.name).toBe('Ville')
    expect(ville!.primaryKey).toEqual(['code'])
    expect(ville!.columns.map((column) => column.spec?.name)).toEqual(['INTEGER', 'VARCHAR', 'TIMESTAMP'])
    expect(ville!.columns[0]).toMatchObject({ notNull: true, autoIncrement: true })
    expect(personne!.primaryKey).toEqual(['id'])
    expect(personne!.columns[0]).toMatchObject({ autoIncrement: true })
    expect(personne!.columns[2]!.spec).toEqual({ name: 'NUMERIC', precision: 8, scale: 3 })
    expect(personne!.foreignKeys).toEqual([{ columns: ['ville'], table: 'Ville', refColumns: ['code'] }])
    expect(personne!.uniques).toEqual([['ville']])
    expect(personne!.columns.map((column) => column.name)).toEqual(['id', 'ville', 'solde', 'x'])
  })

  it('lit les références en ligne et les clés ajoutées après coup', () => {
    const schema = parseSqlSchema(`
      CREATE TABLE a (id INT PRIMARY KEY);
      CREATE TABLE b (id INT, a_id INT REFERENCES a, PRIMARY KEY (id));
      CREATE TABLE c (x INT, y INT);
      ALTER TABLE c ADD PRIMARY KEY (x, y), ADD CONSTRAINT fk_c_b FOREIGN KEY (x) REFERENCES b (id);
      ALTER TABLE absente ADD FOREIGN KEY (z) REFERENCES a (id);
    `)
    expect(schema.tables[1]!.foreignKeys).toEqual([{ columns: ['a_id'], table: 'a', refColumns: [] }])
    expect(schema.tables[2]!.primaryKey).toEqual(['x', 'y'])
    expect(schema.tables[2]!.foreignKeys).toEqual([{ columns: ['x'], table: 'b', refColumns: ['id'] }])
    expect(schema.notes).toEqual([{ kind: 'unknown-alter', table: 'absente' }])
  })

  it('ne lève jamais d’exception, même sur du texte quelconque', () => {
    for (const text of ['', ';;;', 'bonjour', 'CREATE TABLE', 'CREATE TABLE x (', "CREATE TABLE 'x' (a INT", '/* jamais fermé', '`', 'ALTER TABLE', ')))(((']) {
      expect(() => parseSqlSchema(text)).not.toThrow()
    }
    expect(parseSqlSchema('bonjour tout le monde').tables).toEqual([])
  })

  it('reconnaît les alias usuels et refuse un type inconnu', () => {
    expect(readSqlType('int4')).toEqual({ name: 'INTEGER' })
    expect(readSqlType('INT(11) unsigned')).toEqual({ name: 'INT', unsigned: true })
    expect(readSqlType('longtext')).toEqual({ name: 'TEXT' })
    expect(readSqlType('timestamptz')).toEqual({ name: 'TIMESTAMP WITH TIME ZONE' })
    expect(readSqlType('NVARCHAR(40)')).toEqual({ name: 'VARCHAR', length: 40 })
    expect(readSqlType('bool')).toEqual({ name: 'BOOLEAN' })
    expect(readSqlType('GEOMETRY')).toBeNull()
  })
})
