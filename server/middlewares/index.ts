// server/middlewares/index.ts

export {
  type IDatabaseHealthStatus,
  type IMiddlewareRequest,
  type NextFunction,
  type MiddlewareFn,
  executeMiddlewarePipeline
} from './types.js';

export {
  type IDatabaseMiddlewareOptions,
  verificarPuenteBaseDatos,
  createDatabaseConnectionMiddleware,
  databaseHealthCheckHandler
} from './databaseConnectionMiddleware.js';

export {
  type ICorsSecurityOptions,
  createCorsAndSecurityHeadersMiddleware
} from './corsAndSecurityHeadersMiddleware.js';

export {
  type IRequestParserOptions,
  createRequestParserMiddleware
} from './requestParserMiddleware.js';

export {
  type ISessionTokenPayload,
  firmarTokenSesion,
  verificarTokenSesion,
  createAuthMiddleware,
  requireRoles,
  requireJurisdictionScope
} from './authRbacMiddleware.js';

export {
  type IAuditLoggerOptions,
  createAuditLoggerMiddleware
} from './auditLoggerMiddleware.js';

export {
  type IMySqlLikeError,
  type IErrorMappingResult,
  mapearErrorSistema,
  createErrorHandlerMiddleware
} from './errorHandlerMiddleware.js';
