import { GeneratedPlan } from "../types";

export function generatePythonScript(plan: GeneratedPlan): string {
  // We use JSON.stringify to get a valid JSON string.
  const safeData = JSON.stringify(plan);

  return `import json
import os
try:
    from docx import Document
    from docx.shared import Pt
    from docx.enum.text import WD_ALIGN_PARAGRAPH
except ImportError:
    print("ERROR: La librería 'python-docx' no está instalada.")
    print("Por favor ejecuta: pip install python-docx")
    exit()

# DATOS DEL PLAN (Insertados por la App Web)
json_data = r'''${safeData}'''
PLAN_DATA = json.loads(json_data)

def force_format(cell_or_paragraph):
    """
    Fuerza recursivamente la fuente Times New Roman 12 en una celda o párrafo.
    """
    paragraphs = []
    if hasattr(cell_or_paragraph, 'paragraphs'):
        paragraphs = cell_or_paragraph.paragraphs
    else:
        paragraphs = [cell_or_paragraph]

    for p in paragraphs:
        # Asegurar formato de párrafo
        p.style = None # Limpiar estilo para evitar herencias no deseadas
        for run in p.runs:
            run.font.name = 'Times New Roman'
            run.font.size = Pt(12)

def find_column_indices(header_row):
    """
    Intenta identificar dinámicamente qué columna es cuál basándose en el texto del encabezado.
    Retorna un diccionario con los índices.
    """
    mapping = {}
    cells = [c.text.strip().lower() for c in header_row.cells]
    
    for idx, text in enumerate(cells):
        if "tema" in text or "contenido" in text:
            mapping['topic'] = idx
        elif "estrategia" in text:
            mapping['strategy'] = idx
        elif "actividad" in text or "aprendizaje" in text:
            mapping['activity'] = idx
        elif "recurso" in text or "material" in text:
            mapping['resources'] = idx
        elif "evaluaci" in text or "instrumento" in text:
            mapping['evaluation'] = idx
        elif "evidencia" in text or "producto" in text:
            mapping['evidence'] = idx
            
    return mapping

def fill_planning(filename, output_filename):
    if not os.path.exists(filename):
        print(f"ERROR: No se encontró el archivo '{filename}'.")
        return

    try:
        doc = Document(filename)
    except Exception as e:
        print(f"Error al abrir DOCX: {e}")
        return

    print(f"Procesando: {PLAN_DATA['subject']}")
    
    tables_processed = 0
    
    for table in doc.tables:
        # Intentamos mapear las columnas usando la primera fila
        if not table.rows: continue
        
        # Asumimos que la fila 0 son headers. Si no, intentamos la 1.
        col_map = find_column_indices(table.rows[0])
        if not col_map and len(table.rows) > 1:
            col_map = find_column_indices(table.rows[1])
        
        # Si no encontramos mapeo, saltamos esta tabla (probablemente no es la de planeación)
        if 'topic' not in col_map: 
            continue

        print(f" -> Tabla de contenidos detectada. Columnas: {col_map}")
        tables_processed += 1

        # Iterar filas de contenido
        for row in table.rows:
            cells = row.cells
            # Seguridad: no acceder a índices fuera de rango
            max_idx = len(cells) - 1
            
            # Obtener el texto del tema de la columna detectada
            topic_idx = col_map.get('topic')
            if topic_idx > max_idx: continue
            
            row_topic_text = cells[topic_idx].text.strip()
            
            # Buscar coincidencia en nuestro PLAN
            matched_item = None
            for item in PLAN_DATA['activities']:
                # Coincidencia flexible: Si el texto de la IA está dentro del texto del Word o viceversa
                # (siempre que sea suficientemente largo para evitar falsos positivos)
                if len(item['topic']) > 4 and (item['topic'] in row_topic_text or row_topic_text in item['topic']):
                    matched_item = item
                    break
            
            if matched_item:
                print(f"    -> Rellenando: {matched_item['topic']}")
                
                # Función auxiliar para rellenar y formatear
                def fill_cell(key_name, cell_idx):
                    if cell_idx is not None and cell_idx <= max_idx:
                        cell = cells[cell_idx]
                        # SOLO rellenar si está vacío o casi vacío
                        if len(cell.text.strip()) < 5:
                            cell.text = matched_item[key_name]
                            force_format(cell)
                        else:
                            # Si ya tiene texto, solo forzamos el formato por si acaso
                            force_format(cell)

                fill_cell('strategy', col_map.get('strategy'))
                fill_cell('activity', col_map.get('activity'))
                fill_cell('resources', col_map.get('resources'))
                fill_cell('evaluation', col_map.get('evaluation'))
                
                # Manejo especial para Evidencia
                ev_idx = col_map.get('evidence')
                if ev_idx is not None and ev_idx <= max_idx:
                    fill_cell('evidence', ev_idx)
                elif col_map.get('evaluation') is not None:
                     # Si no hay columna de evidencia, agregarla a Evaluación
                     eval_cell = cells[col_map['evaluation']]
                     if "Evidencia:" not in eval_cell.text:
                         eval_cell.add_paragraph(f"Evidencia: {matched_item['evidence']}")
                         force_format(eval_cell)

    # BIBLIOGRAFÍA
    doc.add_page_break()
    h = doc.add_heading('Bibliografía (Anti-Plagio AI)', level=1)
    force_format(h)
    
    for bib in PLAN_DATA['bibliography']:
        p = doc.add_paragraph(bib['reference'])
        p.style = 'List Bullet'
        force_format(p)

    doc.save(output_filename)
    print(f"Listo. Guardado en: {output_filename}")

if __name__ == "__main__":
    input_file = "Planeacion_Original.docx"
    
    # Limpiar nombre de archivo
    safe_name = "".join([c for c in PLAN_DATA['subject'] if c.isalpha() or c.isdigit() or c==' ']).strip().replace(' ', '_')
    output_file = f"Planeacion_Completa_{safe_name}.docx"

    fill_planning(input_file, output_file)
`;
}