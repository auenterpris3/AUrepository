// server/models/GeographyModel.ts

import { Pool, RowDataPacket } from 'mysql2/promise';

export interface IEstadoSubregionRow extends RowDataPacket {
  id_subregion: number;
  codigo_subregion: string;
  nombre: string;
}

export interface IMunicipioRow extends RowDataPacket {
  id_municipio: number;
  id_subregion: number;
  nombre: string;
}

export interface IParroquiaRow extends RowDataPacket {
  id_parroquia: number;
  id_municipio: number;
  nombre: string;
  ciudad: string | null;
}

export interface IGeografiaCatalogo {
  estados: IEstadoSubregionRow[];
  municipios: IMunicipioRow[];
  parroquias: IParroquiaRow[];
}

export class GeographyModel {
  private db: Pool;

  constructor(databasePool: Pool) {
    this.db = databasePool;
  }

  public async obtenerCatalogoCompleto(): Promise<IGeografiaCatalogo> {
    const [estadosResult, municipiosResult, parroquiasResult] = await Promise.all([
      this.db.execute<IEstadoSubregionRow[]>(
        'SELECT id_subregion, codigo_subregion, nombre FROM estados_subregiones ORDER BY nombre ASC'
      ),
      this.db.execute<IMunicipioRow[]>(
        'SELECT id_municipio, id_subregion, nombre FROM municipios ORDER BY nombre ASC'
      ),
      this.db.execute<IParroquiaRow[]>(
        'SELECT id_parroquia, id_municipio, nombre, ciudad FROM parroquias ORDER BY nombre ASC'
      )
    ]);

    return {
      estados: estadosResult[0],
      municipios: municipiosResult[0],
      parroquias: parroquiasResult[0]
    };
  }
}
