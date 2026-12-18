# Módulo de peso

## Decisiones confirmadas

- El historial pertenece al animal y conserva sus registros al cambiar de tutor. El tutor vigente puede registrar, editar y eliminar mediciones de cualquier origen.
- El alta del animal guarda el peso inicial con la fecha del alta. El formulario permite registrar mediciones manuales. Una historia clínica aporta el peso identificado cuando el tutor acepta y guarda el documento. Una nueva desparasitación con peso aporta una medición con la fecha de aplicación.
- Una medición exige fecha válida y peso decimal positivo. Se admite kg o lb, con un valor canónico en kg. Una historia clínica sin fecha comprobable se omite. Los datos previos sin fecha de medición quedan fuera del historial.
- La unidad de visualización y la tendencia favorable se guardan por usuario. El orden, las variaciones y el peso actual se calculan por fecha de medición. Los registros del mismo día se ordenan por hora de alta y, en caso de empate, por ID.
- La gráfica usa el rango seleccionado y muestra el cambio frente a la medición cronológica anterior, incluso fuera del rango. El historial completo se podrá exportar en XLSX con fecha, kg, lb, variación y origen.

## Backend implementado

1. Historial manual, alta inicial y sincronización con `Animal.weight`. Preparar almacenamiento al arrancar y validar escrituras con la política de propiedad y la reserva de traspaso. Mantener el `PUT` de ficha compatible, registrando los cambios explícitos de peso como mediciones manuales.
2. Preferencias personales y contrato de gráfica y exportación. Flutter usa la fecha de nacimiento disponible para mostrar la edad, y aplica unidad y color al presentar las mediciones.
3. Importación clínica al aceptar el documento, con deduplicación por documento y animal. Usar el peso validado con unidad explícita y una fecha civil comprobable. Conservar las ediciones y bajas de la medición al sustituir o eliminar el documento fuente. Una historia asociada a varios animales requiere asignación inequívoca del dato antes de importar.
4. El historial activo se autoriza con el titular vigente y mantiene el UUID del animal. Al confirmar el traspaso se guarda un corte de solo lectura para el tutor anterior. Los traspasos previos al módulo carecen de ese corte.
5. Desparasitación registra el peso opcional con origen `DEWORMING` en la misma transacción del alta y lo identifica por animal y certificado. El peso actual se elige por fecha de medición. Las ediciones del certificado y del historial se gestionan por separado.

Las pruebas con Mongo local cubren los permisos, el archivo XLSX, el alta clínica, la reversión ante fallos y la conservación del corte tras editar el historial activo. La integración visual se verifica con la [guía completa de Flutter](./frontend-animal-weight.md).
