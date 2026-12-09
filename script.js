

function crearTabla() {
    // Obtiene la cantidad de orígenes (filas) y destinos (columnas) ingresada por el usuario
    const filas = Number(document.getElementById("cantidadOrigenes").value);
    const columnas = Number(document.getElementById("cantidadDestinos").value);

    // Valida que ambos valores sean números enteros dentro del rango permitido (1 a 30)
    if (
        !Number.isInteger(filas) ||
        !Number.isInteger(columnas) ||
        filas < 1 ||
        columnas < 1 ||
        filas > 30 ||
        columnas > 30
    ) {
        alert("Ingresá una cantidad válida de orígenes y destinos (máximo 30).");
        return; // Detiene la ejecución si los datos no son válidos
    }

    // Construye el encabezado superior de la tabla HTML
    let html = `<table>
        <tr>
            <th>Origen / Destino</th>`;

    // Crea una columna de encabezado editable por cada destino
    for (let j = 0; j < columnas; j++) {
        html += `<th>
            <input type="text" id="destino${j}" value="Destino ${j + 1}">
        </th>`;
    }

    // Agrega la columna final para la oferta de cada origen
    html += `<th>Oferta</th></tr>`;

    // Genera las filas correspondientes a cada origen
    for (let i = 0; i < filas; i++) {
        html += `<tr>
            <th>
                <input type="text" id="origen${i}" value="Origen ${i + 1}">
            </th>`;

        // Crea las celdas de costo unitario para cada combinación origen i -> destino j
        for (let j = 0; j < columnas; j++) {
            html += `<td>
                <input type="number" min="0" step="any"
                id="costo${i}_${j}" placeholder="Costo">
            </td>`;
        }

        // Crea la celda donde se ingresará la oferta disponible de este origen
        html += `<td>
            <input type="number" min="0" step="any"
            id="oferta${i}" placeholder="Oferta">
        </td></tr>`;
    }

    // Agrega la fila inferior para ingresar las demandas de cada destino
    html += `<tr><th>Demanda</th>`;

    for (let j = 0; j < columnas; j++) {
        html += `<td>
            <input type="number" min="0" step="any"
            id="demanda${j}" placeholder="Demanda">
        </td>`;
    }

    // Cierra la fila de demanda y la tabla HTML
    html += `<td>-</td></tr></table>`;

    // Inserta la tabla generada dentro del contenedor del DOM
    document.getElementById("contenedorTabla").innerHTML = html;

    // Reinicia el área de resultados antes de resolver
    document.getElementById("resultado").innerHTML =
        "<p>Los resultados aparecerán aquí.</p>";
}

// ============================================================================
// 2. FUNCIONES AUXILIARES DE LECTURA, SEGURIDAD Y FORMATO
// ============================================================================

// Lee y valida un campo numérico del DOM; lanza un error si está vacío o es inválido
function leerNumero(id) {
    const campo = document.getElementById(id);

    // Verifica que el elemento exista y que no se haya dejado en blanco
    if (!campo || campo.value.trim() === "") {
        throw new Error("Completá todos los campos numéricos.");
    }

    const numero = Number(campo.value);

    // Comprueba que sea un número finito y mayor o igual a cero
    if (!Number.isFinite(numero) || numero < 0) {
        throw new Error("Ingresá solamente números positivos o cero.");
    }

    return numero;
}

// Escapa caracteres especiales para evitar inyección HTML (XSS) al mostrar nombres ingresados por el usuario
function escaparHTML(texto) {
    return String(texto).replace(/[&<>"']/g, caracter => ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#39;"
    })[caracter]);
}

// Formatea números redondeando hasta 2 decimales y eliminando ceros innecesarios a la derecha
function formato(numero) {
    return Number(numero.toFixed(2)).toString();
}

// ============================================================================
// 3. CÁLCULO DE PENALIZACIONES Y BÚSQUEDA DE MENOR COSTO (MÉTODO DE VOGEL)
// ============================================================================

// Calcula la penalización de una fila: diferencia entre los dos costos más bajos activos
function calcularPenalizacionFila(fila, costos, columnasActivas) {
    let valores = [];

    // Reúne únicamente los costos de columnas que aún tienen demanda pendiente
    for (let j = 0; j < columnasActivas.length; j++) {
        if (columnasActivas[j]) {
            valores.push(costos[fila][j]);
        }
    }

    // Ordena los costos activos de menor a mayor
    valores.sort((a, b) => a - b);

    // Si no quedan columnas activas, no hay penalización
    if (valores.length === 0) return null;

    // Si solo queda una columna activa, se toma ese único costo como penalización
    if (valores.length === 1) return valores[0];

    // Penalización estándar de Vogel: segundo menor costo menos menor costo
    return valores[1] - valores[0];
}

// Calcula la penalización de una columna: diferencia entre los dos costos más bajos activos
function calcularPenalizacionColumna(columna, costos, filasActivas) {
    let valores = [];

    // Reúne únicamente los costos de filas que aún tienen oferta disponible
    for (let i = 0; i < filasActivas.length; i++) {
        if (filasActivas[i]) {
            valores.push(costos[i][columna]);
        }
    }

    // Ordena los costos activos de menor a mayor
    valores.sort((a, b) => a - b);

    // Si no quedan filas activas, no hay penalización
    if (valores.length === 0) return null;

    // Si solo queda una fila activa, devuelve ese valor
    if (valores.length === 1) return valores[0];

    // Devuelve la diferencia entre el segundo menor y el menor costo
    return valores[1] - valores[0];
}

// Busca la celda de menor costo dentro de la fila o columna seleccionada (y ante empate de costo, mayor asignación)
function buscarMenorCosto(
    tipo,
    indice,
    costos,
    filasActivas,
    columnasActivas,
    ofertaRestante,
    demandaRestante
) {
    let mejor = null;

    for (let i = 0; i < filasActivas.length; i++) {
        for (let j = 0; j < columnasActivas.length; j++) {
            // Ignora celdas cuya fila o columna ya fue satisfecha/agotada
            if (!filasActivas[i] || !columnasActivas[j]) continue;

            // Si se eligió una fila, restringe la búsqueda solo a esa fila
            if (tipo === "fila" && i !== indice) continue;

            // Si se eligió una columna, restringe la búsqueda solo a esa columna
            if (tipo === "columna" && j !== indice) continue;

            // Máxima cantidad que podría enviarse en esta celda sin superar oferta ni demanda
            let cantidad = Math.min(
                ofertaRestante[i],
                demandaRestante[j]
            );

            let costo = costos[i][j];

            // Actualiza si es la primera opción válida, si tiene menor costo,
            // o si empata en costo pero permite asignar más unidades
            if (
                mejor === null ||
                costo < mejor.costo ||
                (costo === mejor.costo && cantidad > mejor.cantidad)
            ) {
                mejor = {
                    fila: i,
                    columna: j,
                    costo: costo,
                    cantidad: cantidad
                };
            }
        }
    }

    return mejor;
}

// ============================================================================
// 4. RENDERIZADO DE LA TABLA DE PENALIZACIONES POR PASO
// ============================================================================
function mostrarTablaPenalizaciones(
    costos,
    oferta,
    demanda,
    nombresOrigen,
    nombresDestino,
    penalizacionesFilas,
    penalizacionesColumnas,
    filasActivas,
    columnasActivas,
    seleccion
) {
    let html = `
        <h3>Matriz de costos y penalizaciones</h3>

        <table>
            <tr>
                <th>Origen / Destino</th>`;

    // Encabezados de destinos
    for (let j = 0; j < demanda.length; j++) {
        html += `<th>${escaparHTML(nombresDestino[j])}</th>`;
    }

    html += `
        <th>Oferta</th>
        <th>Penalización</th>
        </tr>`;

    // Recorre cada fila para mostrar costos restantes, oferta restante y penalización
    for (let i = 0; i < oferta.length; i++) {
        // Indica si esta fila fue la seleccionada por tener la mayor penalización
        let seleccionada =
            seleccion.tipo === "fila" &&
            seleccion.indice === i;

        html += `
            <tr>
                <th style="${seleccionada ? 'background:#b9d9f5;' : ''}">
                    ${escaparHTML(nombresOrigen[i])}
                </th>`;

        for (let j = 0; j < demanda.length; j++) {
            let activa = filasActivas[i] && columnasActivas[j];

            // Indica si esta celda específica es la elegida para asignar en el paso actual
            let elegida =
                seleccion.fila === i &&
                seleccion.columna === j;

            let estilo = "";

            if (elegida) {
                estilo = "background:#9dcaf0; font-weight:bold; border:2px solid #2874c7;";
            } else if (!activa) {
                estilo = "background:#eeeeee; color:#999;";
            }

            html += `
                <td style="${estilo}">
                    ${activa ? formato(costos[i][j]) : "-"}
                </td>`;
        }

        html += `
            <td>${formato(oferta[i])}</td>
            <td style="${seleccionada ? 'background:#b9d9f5;font-weight:bold;' : ''}">
                ${penalizacionesFilas[i] === null
                    ? "-"
                    : formato(penalizacionesFilas[i])}
            </td>
            </tr>`;
    }

    // Fila de demanda restante de cada destino
    html += `
        <tr>
            <th>Demanda</th>`;

    for (let j = 0; j < demanda.length; j++) {
        html += `<td>${formato(demanda[j])}</td>`;
    }

    html += `<td>-</td><td>-</td></tr>`;

    // Fila de penalizaciones calculadas para cada columna
    html += `<tr>
        <th>Penalización</th>`;

    for (let j = 0; j < demanda.length; j++) {
        let seleccionada =
            seleccion.tipo === "columna" &&
            seleccion.indice === j;

        html += `
            <td style="${seleccionada ? 'background:#b9d9f5;font-weight:bold;' : ''}">
                ${penalizacionesColumnas[j] === null
                    ? "-"
                    : formato(penalizacionesColumnas[j])}
            </td>`;
    }

    html += `<td>-</td><td>-</td></tr>`;

    html += `</table>`;

    return html;
}

// ============================================================================
// 5. ALGORITMO PRINCIPAL: MÉTODO DE APROXIMACIÓN DE VOGEL (VAM)
// ============================================================================
function resolverVogel() {
    try {
        // Verifica que exista una cantidad válida de filas y columnas antes de leer datos
        const filas = Number(document.getElementById("cantidadOrigenes").value);
        const columnas = Number(document.getElementById("cantidadDestinos").value);

        if (
            !Number.isInteger(filas) ||
            !Number.isInteger(columnas) ||
            filas < 1 ||
            columnas < 1 ||
            filas > 30 ||
            columnas > 30
        ) {
            throw new Error("Primero generá una tabla válida.");
        }

        let costos = [];
        let oferta = [];
        let demanda = [];

        let nombresOrigen = [];
        let nombresDestino = [];

        // Lee los nombres personalizados de los orígenes (o usa uno por defecto)
        for (let i = 0; i < filas; i++) {
            nombresOrigen.push(
                document.getElementById(`origen${i}`).value || `Origen ${i + 1}`
            );
        }

        // Lee los nombres personalizados de los destinos (o usa uno por defecto)
        for (let j = 0; j < columnas; j++) {
            nombresDestino.push(
                document.getElementById(`destino${j}`).value || `Destino ${j + 1}`
            );
        }

        // Carga la matriz de costos unitarios y el vector de ofertas
        for (let i = 0; i < filas; i++) {
            costos[i] = [];

            for (let j = 0; j < columnas; j++) {
                costos[i][j] = leerNumero(`costo${i}_${j}`);
            }

            oferta[i] = leerNumero(`oferta${i}`);
        }

        // Carga el vector de demandas
        for (let j = 0; j < columnas; j++) {
            demanda[j] = leerNumero(`demanda${j}`);
        }

        // Suma oferta total y demanda total para comprobar si el problema está balanceado
        let totalOferta = oferta.reduce((a, b) => a + b, 0);
        let totalDemanda = demanda.reduce((a, b) => a + b, 0);

        let pasos = "";

        // Equilibra el modelo de transporte agregando origen o destino ficticio con costo 0 si hace falta
        if (totalOferta > totalDemanda) {
            let diferencia = totalOferta - totalDemanda;

            nombresDestino.push("Destino ficticio");
            demanda.push(diferencia);

            for (let i = 0; i < costos.length; i++) {
                costos[i].push(0);
            }

            pasos += `
                <p>
                    Se agregó un destino ficticio con una demanda de
                    ${formato(diferencia)} y costo cero.
                </p>`;
        } else if (totalDemanda > totalOferta) {
            let diferencia = totalDemanda - totalOferta;

            nombresOrigen.push("Origen ficticio");
            oferta.push(diferencia);

            costos.push(Array(demanda.length).fill(0));

            pasos += `
                <p>
                    Se agregó un origen ficticio con una oferta de
                    ${formato(diferencia)} y costo cero.
                </p>`;
        } else {
            pasos += `<p>La oferta y la demanda están equilibradas.</p>`;
        }

        // Dimensiones finales del problema ya equilibrado
        const m = oferta.length;
        const n = demanda.length;

        // Crea copias mutables para ir descontando oferta y demanda a medida que se asigna
        let ofertaRestante = [...oferta];
        let demandaRestante = [...demanda];

        // Inicializa en 0 la matriz donde se guardarán las unidades asignadas en cada celda
        let asignaciones = Array.from(
            { length: m },
            () => Array(n).fill(0)
        );

        // Marca como activas solo las filas y columnas con disponibilidad/demanda mayor a 0
        let filasActivas = oferta.map(valor => valor > 0);
        let columnasActivas = demanda.map(valor => valor > 0);

        let totalCosto = 0;
        let detalle = "";
        let tablasPasos = "";
        let numeroPaso = 1;

        // Repite el ciclo mientras existan al menos una fila activa y una columna activa
        while (
            filasActivas.some(Boolean) &&
            columnasActivas.some(Boolean)
        ) {
            let penalizacionesFilas = [];
            let penalizacionesColumnas = [];

            // Variables para rastrear la penalización más alta entre filas y columnas
            let mayorPenalizacion = -Infinity;
            let tipoElegido = "";
            let indiceElegido = -1;
            let menorCostoElegido = Infinity;

            // Calcula penalizaciones de todas las filas y busca la de mayor penalización
            for (let i = 0; i < m; i++) {
                let penalizacion = filasActivas[i]
                    ? calcularPenalizacionFila(i, costos, columnasActivas)
                    : null;

                penalizacionesFilas[i] = penalizacion;

                if (penalizacion === null) continue;

                // Busca el menor costo activo dentro de la fila i (usado como criterio de desempate)
                let menorCosto = Infinity;

                for (let j = 0; j < n; j++) {
                    if (columnasActivas[j]) {
                        menorCosto = Math.min(menorCosto, costos[i][j]);
                    }
                }

                // Elige esta fila si supera la mayor penalización o si empata y ofrece menor costo unitario
                if (
                    penalizacion > mayorPenalizacion ||
                    (
                        penalizacion === mayorPenalizacion &&
                        menorCosto < menorCostoElegido
                    )
                ) {
                    mayorPenalizacion = penalizacion;
                    tipoElegido = "fila";
                    indiceElegido = i;
                    menorCostoElegido = menorCosto;
                }
            }

            // Calcula penalizaciones de todas las columnas y compara contra la mejor encontrada
            for (let j = 0; j < n; j++) {
                let penalizacion = columnasActivas[j]
                    ? calcularPenalizacionColumna(j, costos, filasActivas)
                    : null;

                penalizacionesColumnas[j] = penalizacion;

                if (penalizacion === null) continue;

                // Busca el menor costo activo dentro de la columna j (criterio de desempate)
                let menorCosto = Infinity;

                for (let i = 0; i < m; i++) {
                    if (filasActivas[i]) {
                        menorCosto = Math.min(menorCosto, costos[i][j]);
                    }
                }

                if (
                    penalizacion > mayorPenalizacion ||
                    (
                        penalizacion === mayorPenalizacion &&
                        menorCosto < menorCostoElegido
                    )
                ) {
                    mayorPenalizacion = penalizacion;
                    tipoElegido = "columna";
                    indiceElegido = j;
                    menorCostoElegido = menorCosto;
                }
            }

            // Corte de seguridad si no se pudo seleccionar ninguna fila o columna
            if (indiceElegido === -1) break;

            // Dentro de la fila o columna elegida, ubica la celda con menor costo
            let mejor = buscarMenorCosto(
                tipoElegido,
                indiceElegido,
                costos,
                filasActivas,
                columnasActivas,
                ofertaRestante,
                demandaRestante
            );

            if (mejor === null) break;

            let filaElegida = mejor.fila;
            let columnaElegida = mejor.columna;
            let menorCosto = mejor.costo;

            // Guarda el HTML del paso actual mostrando la tabla y la decisión tomada
            tablasPasos += `
                <h3>Paso ${numeroPaso}: Cálculo de penalizaciones</h3>

                ${mostrarTablaPenalizaciones(
                    costos,
                    ofertaRestante,
                    demandaRestante,
                    nombresOrigen,
                    nombresDestino,
                    penalizacionesFilas,
                    penalizacionesColumnas,
                    filasActivas,
                    columnasActivas,
                    {
                        tipo: tipoElegido,
                        indice: indiceElegido,
                        fila: filaElegida,
                        columna: columnaElegida
                    }
                )}

                <p>
                    La mayor penalización es
                    <strong>${formato(mayorPenalizacion)}</strong>.
                    Se selecciona la ${tipoElegido}
                    ${tipoElegido === "fila"
                        ? escaparHTML(nombresOrigen[indiceElegido])
                        : escaparHTML(nombresDestino[indiceElegido])}.
                </p>

                <p>
                    El menor costo de esa ${tipoElegido} es
                    <strong>${formato(menorCosto)}</strong>.
                </p>
            `;

            // Asigna la mayor cantidad posible sin exceder la oferta o demanda restante
            let cantidad = Math.min(
                ofertaRestante[filaElegida],
                demandaRestante[columnaElegida]
            );

            // Registra la asignación y descuenta las unidades de oferta y demanda restantes
            asignaciones[filaElegida][columnaElegida] += cantidad;

            ofertaRestante[filaElegida] -= cantidad;
            demandaRestante[columnaElegida] -= cantidad;

            // Evita residuos decimales de punto flotante (ej. 1e-16) que deberían ser 0
            if (Math.abs(ofertaRestante[filaElegida]) < 1e-9) {
                ofertaRestante[filaElegida] = 0;
            }

            if (Math.abs(demandaRestante[columnaElegida]) < 1e-9) {
                demandaRestante[columnaElegida] = 0;
            }

            // Calcula el costo parcial de esta asignación y lo suma al costo total
            let costoAsignacion = cantidad * menorCosto;
            totalCosto += costoAsignacion;

            // Registra la explicación textual de la asignación realizada en este paso
            detalle += `
                <p>
                    <strong>Asignación ${numeroPaso}:</strong>
                    Se asignan <strong>${formato(cantidad)}</strong>
                    unidades de
                    ${escaparHTML(nombresOrigen[filaElegida])}
                    a
                    ${escaparHTML(nombresDestino[columnaElegida])}.
                </p>

                <p>
                    Cálculo del costo:
                    ${formato(cantidad)} × ${formato(menorCosto)}
                    = <strong>${formato(costoAsignacion)}</strong>.
                </p>
            `;

            // Desactiva la fila si su oferta llegó a cero y/o la columna si su demanda llegó a cero
            if (ofertaRestante[filaElegida] === 0) {
                filasActivas[filaElegida] = false;
            }

            if (demandaRestante[columnaElegida] === 0) {
                columnasActivas[columnaElegida] = false;
            }

            numeroPaso++;
        }

        // Verifica que no haya quedado oferta o demanda sin asignar al finalizar el bucle
        if (
            ofertaRestante.some(valor => valor > 1e-9) ||
            demandaRestante.some(valor => valor > 1e-9)
        ) {
            throw new Error("No se pudieron completar todas las asignaciones. Revisá los datos.");
        }

        // Construye la tabla final con las cantidades asignadas en cada celda
        let tablaResultado = `
            <h3>Cuadro solución</h3>

            <table>
                <tr>
                    <th>Origen / Destino</th>`;

        for (let j = 0; j < n; j++) {
            tablaResultado += `
                <th>${escaparHTML(nombresDestino[j])}</th>`;
        }

        tablaResultado += `<th>Oferta</th></tr>`;

        for (let i = 0; i < m; i++) {
            tablaResultado += `
                <tr>
                    <th>${escaparHTML(nombresOrigen[i])}</th>`;

            for (let j = 0; j < n; j++) {
                tablaResultado += `
                    <td>${asignaciones[i][j] > 0
                        ? formato(asignaciones[i][j])
                        : "-"}</td>`;
            }

            tablaResultado += `
                <td>${formato(oferta[i])}</td>
                </tr>`;
        }

        tablaResultado += `<tr><th>Demanda</th>`;

        for (let j = 0; j < n; j++) {
            tablaResultado += `
                <td>${formato(demanda[j])}</td>`;
        }

        tablaResultado += `<td>-</td></tr></table>`;

        // Renderiza en pantalla el balanceo, cada paso de penalización, el detalle y el costo total
        document.getElementById("resultado").innerHTML = `
            <h2>Resultado del Método de Aproximación de Vogel</h2>

            ${pasos}

            ${tablasPasos}

            <h3>Procedimiento de asignación</h3>

            ${detalle}

            ${tablaResultado}

            <h2>Costo total: ${formato(totalCosto)}</h2>

            <p>
                Se obtuvo una solución inicial utilizando
                el método de Aproximación de Vogel.
            </p>
        `;
    } catch (error) {
        // Muestra cualquier error de validación o ejecución en un cuadro de alerta
        alert(error.message);
    }
}

// ============================================================================
// 6. INICIALIZACIÓN
// ============================================================================

// Genera automáticamente la tabla inicial apenas termina de cargarse el HTML
document.addEventListener("DOMContentLoaded", crearTabla);

