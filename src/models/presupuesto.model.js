import mongoose, { Schema } from "mongoose";

const itemPresupuestoSchema = new Schema(
  {
    categoria: {
      type: Schema.Types.ObjectId,
      ref: "Categoria",
      required: [true, "La categoría es obligatoria"]
    },
    proyectado: {
      type: Number,
      required: [true, "El monto proyectado es obligatorio"],
      min: [0, "El monto proyectado no puede ser negativo"],
      default: 0
    }
  },
  { _id: false } // Evita generar un ObjectId innecesario por cada fila del array
);

const presupuestoSchema = new Schema(
  {
    usuario: {
      type: Schema.Types.ObjectId,
      ref: "Usuario",
      required: [true, "El usuario es obligatorio"]
    },
    anio: {
      type: Number,
      required: [true, "El año es obligatorio"],
      min: [2000, "El año no es válido"]
    },
    mes: {
      type: String,
      required: [true, "El mes es obligatorio"],
      enum: {
        values: ["01", "02", "03", "04", "05", "06", "07", "08", "09", "10", "11", "12"],
        message: "El mes debe tener formato de dos dígitos (01 al 12)"
      }
    },
    items: {
      type: [itemPresupuestoSchema],
      default: []
    }
  },
  {
    timestamps: true,
    versionKey: false
  }
);

// Índice compuesto único: evita que un mismo usuario tenga dos presupuestos duplicados para el mismo mes y año
presupuestoSchema.index({ usuario: 1, anio: 1, mes: 1 }, { unique: true });

const Presupuesto = mongoose.model("Presupuesto", presupuestoSchema);

export default Presupuesto;