import Presupuesto from "../models/presupuesto.model.js";
import Categoria from "../models/categoria.model.js";
import Transaccion from "../models/transaccion.model.js";

export const listarPresupuestoAnual = async (req, res) => {
  try {
    const idUsuario = req.idUsuario;
    const anioActual = new Date().getFullYear();
    const anio = parseInt(req.query.anio) || anioActual;

    // 1. Traemos las categorías activas (usando $or para cubrir categorías del usuario o globales si existieran)
    const categoriasActivas = await Categoria.find({
      $or: [{ usuario: idUsuario }, { usuario: { $exists: false } }],
      activo: { $ne: false }
    }).lean();

    // 2. Calculamos dinámicamente los años disponibles
    const aniosPresupuestos = await Presupuesto.distinct("anio", { usuario: idUsuario });
    const aniosDisponibles = Array.from(
      new Set([anioActual, anio, ...aniosPresupuestos])
    ).sort((a, b) => b - a);

    // 3. Traemos SOLO los presupuestos creados en la BD para ese año
    const presupuestosGuardados = await Presupuesto.find({ usuario: idUsuario, anio })
      .sort({ mes: 1 })
      .lean();

    if (presupuestosGuardados.length === 0) {
      return res.status(200).json({
        aniosDisponibles,
        categoriasActivas,
        reporteAnual: []
      });
    }

    // 4. Traemos las transacciones en estado "Completado" de ese año
    const inicioAnio = new Date(Date.UTC(anio, 0, 1, 0, 0, 0));
    const finAnio = new Date(Date.UTC(anio, 11, 31, 23, 59, 59, 999));

    const transaccionesCompletadas = await Transaccion.find({
      usuario: idUsuario,
      estado: "Completado",
      fecha: { $gte: inicioAnio, $lte: finAnio }
    }).lean();

    // 5. Armamos el reporte cruzando Proyectado + Transacciones Completadas del mes
    const reporteAnual = presupuestosGuardados.map((presupuestoMes) => {
      const indexMes = parseInt(presupuestoMes.mes, 10) - 1;

      // Filtramos transacciones completadas de este mes (usando getUTCMonth para evitar desfases horarios)
      const transacMes = transaccionesCompletadas.filter(t => {
        const fechaT = new Date(t.fecha);
        return fechaT.getUTCMonth() === indexMes;
      });

      // UNIMOS: IDs de categorías proyectadas + IDs de categorías con transacciones completadas en el mes
      const idsCategoriasProyectadas = (presupuestoMes.items || []).map(i => i.categoria.toString());
      const idsCategoriasConMovs = transacMes
        .filter(t => t.categoria)
        .map(t => t.categoria.toString());

      const idsUnicosMes = Array.from(new Set([...idsCategoriasProyectadas, ...idsCategoriasConMovs]));

      // Calculamos fila por fila
      const detalleCategorias = idsUnicosMes.map(catIdStr => {
        const catInfo = categoriasActivas.find(c => c._id.toString() === catIdStr);
        
        const nombreCat = catInfo ? catInfo.nombre : "Categoría sin nombre";
        const tipoCat = catInfo ? catInfo.tipo : "Gasto";

        // Buscamos si tenía monto proyectado
        const itemProyectado = (presupuestoMes.items || []).find(
          i => i.categoria.toString() === catIdStr
        );
        const proyectado = itemProyectado ? itemProyectado.proyectado : 0;

        // Sumamos todas las transacciones "Completado" de esta categoría en este mes
        const transacCat = transacMes.filter(
          t => t.categoria && t.categoria.toString() === catIdStr
        );

        let real = 0;
        transacCat.forEach(t => {
          if (t.tipo === "Ingreso" || t.tipo === "Gasto") {
            real += Number(t.monto) || 0;
          }
        });

        // Diferencia: Si es Ingreso (Real - Proyectado), si es Gasto (Proyectado - Real)
        const dif = tipoCat === "Ingreso" ? (real - proyectado) : (proyectado - real);

        return {
          categoriaId: catIdStr,
          nombre: nombreCat,
          tipo: tipoCat,
          proyectado,
          real,
          dif
        };
      });

      const totalProyectado = detalleCategorias.reduce((acc, c) => acc + c.proyectado, 0);
      const totalReal = detalleCategorias.reduce((acc, c) => acc + c.real, 0);
      const totalDif = detalleCategorias.reduce((acc, c) => acc + c.dif, 0);

      return {
        _id: presupuestoMes._id,
        mes: presupuestoMes.mes,
        anio: presupuestoMes.anio,
        categorias: detalleCategorias,
        totales: {
          proyectado: totalProyectado,
          real: totalReal,
          dif: totalDif
        }
      };
    });

    res.status(200).json({ aniosDisponibles, categoriasActivas, reporteAnual });
  } catch (error) {
    console.error("Error en listarPresupuestoAnual:", error);
    res.status(500).json({ mensaje: "Ocurrió un error al calcular los presupuestos" });
  }
};

export const guardarPresupuestoMes = async (req, res) => {
  try {
    const idUsuario = req.idUsuario;
    const { _id, anio, mes, items } = req.body;

    if (!items || items.length === 0) {
      return res.status(400).json({ mensaje: "Debés agregar al menos una categoría al presupuesto" });
    }

    if (!_id) {
      const yaExiste = await Presupuesto.findOne({ usuario: idUsuario, anio, mes });
      if (yaExiste) {
        return res.status(400).json({ mensaje: `Ya existe un presupuesto creado para ${mes}/${anio}. Editalo desde la lista.` });
      }
    }

    const filtro = _id 
      ? { _id, usuario: idUsuario } 
      : { usuario: idUsuario, anio, mes };

    const presupuestoActualizado = await Presupuesto.findOneAndUpdate(
      filtro,
      { usuario: idUsuario, anio, mes, items },
      { 
        returnDocument: 'after', 
        upsert: true, 
        runValidators: true 
      }
    );

    res.status(200).json({
      mensaje: `Presupuesto ${mes}/${anio} guardado correctamente`,
      presupuesto: presupuestoActualizado
    });
  } catch (error) {
    console.error("Error al guardar presupuesto:", error);
    res.status(500).json({ mensaje: "Ocurrió un error, no se pudo guardar el presupuesto" });
  }
};