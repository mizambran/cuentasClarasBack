import { Router } from "express";
import { guardarPresupuestoMes, listarPresupuestoAnual } from "../controllers/presupuesto.controllers.js";
import verificarJWT from '../middlewares/verificarJWT.js'


const router = Router()

router.route('/').get(verificarJWT, listarPresupuestoAnual).post(verificarJWT, guardarPresupuestoMes).put(verificarJWT, guardarPresupuestoMes)

export default router