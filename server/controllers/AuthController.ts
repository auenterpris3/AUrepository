// server/controllers/AuthController.ts

import crypto from 'node:crypto';
import { UserModel } from '../models/UserModel.js';
import { CodigoRolAU, IHttpRequest, IHttpResponse } from '../types/http.js';

export interface ILoginBody {
  username: string;
  password: string;
  rolSeleccionado?: 'centro_salud' | 'subregion' | 'master' | undefined;
}

export interface IRecuperarClaveBody {
  username: string;
  email: string;
}

export class AuthController {
  private userModel: UserModel;

  constructor(userModel: UserModel) {
    this.userModel = userModel;
  }

  /**
   * Vista asociada: client/src/pages/auth/login.html
   * Valida credenciales, correspondencia jerárquica del rol RBAC y audita el inicio de sesión.
   */
  public async iniciarSesion(req: IHttpRequest<ILoginBody>, res: IHttpResponse): Promise<void> {
    try {
      const { username, password, rolSeleccionado } = req.body;

      if (!username || !password) {
        res.status(400).json({
          ok: false,
          mensaje: 'Debe proporcionar usuario y contraseña institucional.'
        });
        return;
      }

      const usuario = await this.userModel.obtenerPorUsername(username.trim());
      if (!usuario) {
        res.status(401).json({
          ok: false,
          mensaje: 'Credenciales inválidas o cuenta sanitaria inactiva.'
        });
        return;
      }

      const hashEntrada = crypto.createHash('sha256').update(password).digest('hex');
      const passwordCoincide =
        usuario.password_hash === password || usuario.password_hash === hashEntrada;

      if (!passwordCoincide) {
        res.status(401).json({
          ok: false,
          mensaje: 'Credenciales inválidas.'
        });
        return;
      }

      // Validar coherencia entre el selector visual de Login y el rol real RBAC en base de datos
      const rolReal = usuario.codigo_rol as CodigoRolAU;
      const rolesCentro: CodigoRolAU[] = [
        'COORDINADOR_CS',
        'OPERADOR_VAC',
        'REGISTRADOR',
        'MEDICO_EXAMINADOR'
      ];

      // El perfil MASTER se autentica directamente por credenciales sin requerir selector visible en la UI
      const accesoPermitido =
        rolReal === 'MASTER' ||
        (rolSeleccionado === 'subregion' && rolReal === 'SUBREGION') ||
        (rolSeleccionado === 'centro_salud' && rolesCentro.includes(rolReal));

      if (!accesoPermitido) {
        res.status(403).json({
          ok: false,
          mensaje: `El usuario '${usuario.username}' no posee privilegios para ingresar bajo el perfil seleccionado.`
        });
        return;
      }

      await this.userModel.actualizarUltimoAcceso(usuario.id_usuario);

      const etiquetaRol = rolReal === 'MASTER' ? 'acceso_restringido' : (rolSeleccionado ?? rolReal);
      const codigoEvento = `LOG-${Date.now().toString().slice(-6)}`;
      await this.userModel.registrarEventoAuditoria({
        codigoEvento,
        idUsuario: usuario.id_usuario,
        rolEnEvento: rolReal,
        accionEjecutada: `Inicio de sesión exitoso (${etiquetaRol})`,
        direccionIp: req.ip ?? '127.0.0.1'
      });

      const rutaDestino =
        rolReal === 'MASTER'
          ? '/client/src/pages/master/national-dashboard.html'
          : rolReal === 'SUBREGION'
            ? '/client/src/pages/subregion/audit-view.html'
            : '/client/src/pages/health-center/health-center_home.html';

      res.status(200).json({
        ok: true,
        mensaje: `Bienvenido(a), ${usuario.primer_nombre} ${usuario.primer_apellido}.`,
        datos: {
          idUsuario: usuario.id_usuario,
          username: usuario.username,
          codigoRol: rolReal,
          ambitoAdscripcion: usuario.ambito_adscripcion,
          idSubregion: usuario.id_subregion,
          idCentroSalud: usuario.id_centro_salud,
          rutaDestino
        }
      });
    } catch (error) {
      res.status(500).json({
        ok: false,
        mensaje: 'Error interno al procesar la autenticación.',
        errores: [(error as Error).message]
      });
    }
  }

  /**
   * Vista asociada: client/src/pages/auth/recu-pass.html
   */
  public async solicitarRecuperacionClave(
    req: IHttpRequest<IRecuperarClaveBody>,
    res: IHttpResponse
  ): Promise<void> {
    try {
      const { username, email } = req.body;
      if (!username || !email || !email.includes('@')) {
        res.status(400).json({
          ok: false,
          mensaje: 'Ingrese un usuario y correo electrónico institucional válidos.'
        });
        return;
      }

      const usuario = await this.userModel.obtenerPorUsername(username.trim());
      await this.userModel.registrarEventoAuditoria({
        codigoEvento: `LOG-REC-${Date.now().toString().slice(-5)}`,
        idUsuario: usuario ? usuario.id_usuario : null,
        rolEnEvento: usuario ? usuario.codigo_rol : 'INVITADO',
        accionEjecutada: `Solicitud de recuperación de contraseña para ${username}`,
        direccionIp: req.ip ?? '127.0.0.1'
      });

      res.status(200).json({
        ok: true,
        mensaje: `Si los datos coinciden con un expediente activo, se enviaron las instrucciones a ${email}.`
      });
    } catch (error) {
      res.status(500).json({
        ok: false,
        mensaje: 'No fue posible procesar la solicitud de recuperación.',
        errores: [(error as Error).message]
      });
    }
  }
}
