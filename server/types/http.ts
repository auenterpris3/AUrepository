// server/types/http.ts

export type CodigoRolAU =
  | 'MASTER'
  | 'SUBREGION'
  | 'COORDINADOR_CS'
  | 'OPERADOR_VAC'
  | 'REGISTRADOR'
  | 'MEDICO_EXAMINADOR';

export interface IAuthenticatedUser {
  idUsuario: number;
  username: string;
  codigoRol: CodigoRolAU;
  idPersonal: number;
  idSubregion: number | null;
  idCentroSalud: number | null;
}

/**
 * Contrato estructural compatible con Express (Request) y adaptadores HTTP nativos de Node.js.
 */
export interface IHttpRequest<
  TBody = Record<string, unknown>,
  TParams = Record<string, string>,
  TQuery = Record<string, string | undefined>
> {
  body: TBody;
  params: TParams;
  query: TQuery;
  ip?: string | undefined;
  headers?: Record<string, string | string[] | undefined> | undefined;
  user?: IAuthenticatedUser | undefined;
}

export interface IApiResponse<TData = unknown> {
  ok: boolean;
  mensaje: string;
  datos?: TData;
  errores?: string[];
}

/**
 * Contrato estructural compatible con Express (Response).
 */
export interface IHttpResponse {
  status(code: number): IHttpResponse;
  json<TData = unknown>(payload: IApiResponse<TData>): void;
}
