import JSZip from 'jszip';
import { GeneratedPlan, PlannedActivity } from '../types';

const XML_NS = "http://schemas.openxmlformats.org/wordprocessingml/2006/main";

/**
 * Normaliza texto para comparaciones (ignora acentos, mayúsculas, símbolos).
 */
const normalize = (text: string) => {
  return text.toLowerCase()
    .normalize("NFD").replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9\s]/g, "") // Mantener espacios para tokenización
    .trim();
};

/**
 * Divide el texto en tokens significativos (palabras > 2 letras) para comparación difusa.
 */
const getTokens = (text: string) => {
  return normalize(text).split(/\s+/).filter(t => t.length > 2);
};

/**
 * Compara dos textos basándose en la intersección de sus palabras clave.
 * Útil para machear "Unidad 1. Introducción" con "Introducción".
 */
const isFuzzyMatch = (textDoc: string, textPlan: string): boolean => {
  const tokensDoc = getTokens(textDoc);
  const tokensPlan = getTokens(textPlan);
  
  if (tokensDoc.length === 0 || tokensPlan.length === 0) return false;

  // Si hay coincidencia exacta de substring normalizado
  if (normalize(textDoc).includes(normalize(textPlan)) || normalize(textPlan).includes(normalize(textDoc))) {
    return true;
  }
  
  // Coincidencia por intersección de tokens
  const setDoc = new Set(tokensDoc);
  const matches = tokensPlan.filter(token => setDoc.has(token));
  
  // Si coinciden al menos el 40% de las palabras significativas del plan o del doc
  const threshold = Math.min(tokensDoc.length, tokensPlan.length) * 0.4;
  return matches.length >= Math.max(1, threshold);
};

function createWordElement(doc: XMLDocument, tagName: string): Element {
  return doc.createElementNS(XML_NS, tagName);
}

function createStyledParagraphElement(doc: XMLDocument, text: string, isBold: boolean = false): Element {
  const p = createWordElement(doc, "w:p");

  // Propiedades del Párrafo
  const pPr = createWordElement(doc, "w:pPr");
  const spacing = createWordElement(doc, "w:spacing");
  spacing.setAttribute("w:after", "0");
  spacing.setAttribute("w:line", "276");
  spacing.setAttribute("w:lineRule", "auto");
  pPr.appendChild(spacing);
  p.appendChild(pPr);

  // Run
  const r = createWordElement(doc, "w:r");
  const rPr = createWordElement(doc, "w:rPr");
  
  // Fuente Times New Roman
  const rFonts = createWordElement(doc, "w:rFonts");
  rFonts.setAttribute("w:ascii", "Times New Roman");
  rFonts.setAttribute("w:hAnsi", "Times New Roman");
  rFonts.setAttribute("w:cs", "Times New Roman");
  rPr.appendChild(rFonts);

  if (isBold) {
    rPr.appendChild(createWordElement(doc, "w:b"));
  }

  // Tamaño 12pt (24 half-points)
  const sz = createWordElement(doc, "w:sz");
  sz.setAttribute("w:val", "24");
  rPr.appendChild(sz);
  const szCs = createWordElement(doc, "w:szCs");
  szCs.setAttribute("w:val", "24");
  rPr.appendChild(szCs);

  r.appendChild(rPr);

  // Texto
  const t = createWordElement(doc, "w:t");
  t.textContent = text || " ";
  r.appendChild(t);

  p.appendChild(r);
  return p;
}

/**
 * Helper para encontrar elementos independientemente del prefijo de namespace (w:tbl vs tbl)
 */
function findElements(parent: Element | Document, tagName: string): Element[] {
  let elements = Array.from(parent.getElementsByTagName(tagName));
  if (elements.length === 0) {
    elements = Array.from(parent.getElementsByTagName("w:" + tagName));
  }
  return elements;
}

export async function generateModifiedDocx(originalFile: File, plan: GeneratedPlan): Promise<Blob> {
  const zip = new JSZip();
  const arrayBuffer = await originalFile.arrayBuffer();
  const loadedZip = await zip.loadAsync(arrayBuffer);
  
  const docXmlStr = await loadedZip.file("word/document.xml")?.async("string");
  if (!docXmlStr) throw new Error("No se pudo leer document.xml");

  const parser = new DOMParser();
  const xmlDoc = parser.parseFromString(docXmlStr, "application/xml");
  
  const tables = findElements(xmlDoc, "tbl");
  console.log(`Procesando DOCX. Tablas encontradas: ${tables.length}`);

  for (const table of tables) {
    const rows = findElements(table, "tr");
    if (rows.length < 2) continue;

    // 1. DETECCIÓN INTELIGENTE DE CABECERA (SCORING)
    let bestHeaderIdx = -1;
    let maxScore = 0;
    let bestColMap: Record<string, number> = {};

    // Escanear las primeras 10 filas buscando la cabecera
    const scanLimit = Math.min(rows.length, 10);
    
    for (let i = 0; i < scanLimit; i++) {
      const cells = findElements(rows[i], "tc");
      const currentMap: Record<string, number> = {};
      let currentScore = 0;

      cells.forEach((cell, idx) => {
        const text = normalize(cell.textContent || "");
        
        if (text.includes("tema") || text.includes("contenido") || text.includes("bloque") || text.includes("unidad")) {
          currentMap['topic'] = idx;
          currentScore += 2; // El tema es crítico
        } else if (text.includes("estrategia") || text.includes("tecnica")) {
          currentMap['strategy'] = idx;
          currentScore++;
        } else if (text.includes("actividad") || text.includes("secuencia") || text.includes("situacion")) {
          currentMap['activity'] = idx;
          currentScore++;
        } else if (text.includes("recurso") || text.includes("material") || text.includes("medio")) {
          currentMap['resources'] = idx;
          currentScore++;
        } else if (text.includes("evaluaci") || text.includes("instrumento") || text.includes("criterio")) {
          currentMap['evaluation'] = idx;
          currentScore++;
        } else if (text.includes("evidencia") || text.includes("producto") || text.includes("entregable")) {
          currentMap['evidence'] = idx;
          currentScore++;
        }
      });

      if (currentScore > maxScore) {
        maxScore = currentScore;
        bestHeaderIdx = i;
        bestColMap = currentMap;
      }
    }

    // Si no encontramos columna de 'topic', esta tabla no es la de planeación
    if (bestHeaderIdx === -1 || bestColMap['topic'] === undefined) {
      continue;
    }

    console.log(`Tabla de planeación detectada en fila ${bestHeaderIdx}. Mapa:`, bestColMap);

    // 2. PROCESAR FILAS DE CONTENIDO
    for (let r = bestHeaderIdx + 1; r < rows.length; r++) {
      const cells = findElements(rows[r], "tc");
      const topicIdx = bestColMap['topic'];

      if (!cells[topicIdx]) continue;

      const rawRowTopic = cells[topicIdx].textContent || "";
      
      // Si la fila del tema está vacía, saltar
      if (rawRowTopic.trim().length < 2) continue;

      // Buscar coincidencia en el Plan generado
      const matchedActivity = plan.activities.find(act => 
        isFuzzyMatch(rawRowTopic, act.topic)
      );

      if (matchedActivity) {
        console.log(`Match encontrado: Doc[${rawRowTopic}] == Plan[${matchedActivity.topic}]`);

        const updateCell = (colKey: string, content: string) => {
            const idx = bestColMap[colKey];
            if (idx === undefined || !cells[idx]) return;

            const cell = cells[idx];
            const currentText = cell.textContent || "";

            // Solo rellenar si está "vacía" (menos de 5 chars no-espaciales)
            if (currentText.replace(/\s/g, '').length < 5) {
                // Limpiar contenido existente (pero preservar tcPr)
                // Usamos un loop inverso o una lista separada para borrar nodos
                const children = Array.from(cell.childNodes);
                children.forEach(child => {
                    // Borrar todo lo que no sea propiedades de tabla (<w:tcPr>)
                    if (child.nodeName !== "w:tcPr" && (child as Element).tagName !== "w:tcPr") {
                        cell.removeChild(child);
                    }
                });

                // Insertar nuevo párrafo
                const newP = createStyledParagraphElement(xmlDoc, content);
                cell.appendChild(newP);
            }
        };

        updateCell('strategy', matchedActivity.strategy);
        updateCell('activity', matchedActivity.activity);
        updateCell('resources', matchedActivity.resources);
        updateCell('evaluation', matchedActivity.evaluation);
        
        // Manejo de Evidencia
        if (bestColMap['evidence'] !== undefined) {
            updateCell('evidence', matchedActivity.evidence);
        } else if (bestColMap['evaluation'] !== undefined) {
            // Si no hay columna evidencia, revisar si la evaluación ya la tiene
            const evalIdx = bestColMap['evaluation'];
            const evalCell = cells[evalIdx];
            if (evalCell && !(evalCell.textContent || "").toLowerCase().includes("evidencia")) {
                const p = createStyledParagraphElement(xmlDoc, `Evidencia: ${matchedActivity.evidence}`, true);
                evalCell.appendChild(p);
            }
        }
      }
    }
  }

  // 3. AGREGAR BIBLIOGRAFÍA AL FINAL
  const body = findElements(xmlDoc, "body")[0];
  if (body) {
    // Agregar Salto de Página
    const pBreak = createWordElement(xmlDoc, "w:p");
    const rBreak = createWordElement(xmlDoc, "w:r");
    const br = createWordElement(xmlDoc, "w:br");
    br.setAttribute("w:type", "page");
    rBreak.appendChild(br);
    pBreak.appendChild(rBreak);
    body.appendChild(pBreak);

    // Título
    body.appendChild(createStyledParagraphElement(xmlDoc, "Bibliografía Sugerida (Anti-Plagio AI)", true));

    // Items
    plan.bibliography.forEach(bib => {
        body.appendChild(createStyledParagraphElement(xmlDoc, `• ${bib.reference}`, false));
    });
  }

  const serializer = new XMLSerializer();
  const newDocXmlStr = serializer.serializeToString(xmlDoc);
  loadedZip.file("word/document.xml", newDocXmlStr);
  
  return await loadedZip.generateAsync({ type: "blob" });
}
