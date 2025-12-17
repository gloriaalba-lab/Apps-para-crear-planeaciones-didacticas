import { GoogleGenAI, Type, Schema } from "@google/genai";
import { GeneratedPlan, PlannedActivity, BibliographyItem, ChatMessage } from "../types";

// Initialize the client. API_KEY is expected to be in process.env
const ai = new GoogleGenAI({ apiKey: process.env.API_KEY });

// Schema for the preliminary analysis
const BLOOM_ANALYSIS_SCHEMA: Schema = {
  type: Type.OBJECT,
  properties: {
    objectiveFound: { type: Type.STRING, description: "El texto exacto del Objetivo General encontrado en el documento." },
    bloomLevel: { type: Type.INTEGER, description: "El nivel de Bloom (1-6) correspondiente al verbo principal del objetivo." },
    reasoning: { type: Type.STRING, description: "Breve explicación de por qué se asignó ese nivel." }
  },
  required: ["objectiveFound", "bloomLevel"]
};

const PLAN_SCHEMA: Schema = {
  type: Type.OBJECT,
  properties: {
    subject: { type: Type.STRING, description: "Nombre detectado de la materia o tema general" },
    activities: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          topic: { type: Type.STRING, description: "Tema o subtema identificado que estaba vacío" },
          strategy: { type: Type.STRING, description: "Estrategia didáctica alineada al nivel de Bloom detectado" },
          activity: { type: Type.STRING, description: "Secuencia didáctica detallada (Inicio, Desarrollo, Cierre). El desarrollo debe respetar el tope de Bloom." },
          resources: { type: Type.STRING, description: "Materiales y recursos" },
          evaluation: { type: Type.STRING, description: "Instrumento de evaluación" },
          evidence: { type: Type.STRING, description: "Entregable tangible" },
        },
        required: ["topic", "strategy", "activity", "resources", "evaluation", "evidence"]
      }
    }
  },
  required: ["subject", "activities"]
};

// Definition for chat response which might include an updated plan
const CHAT_RESPONSE_SCHEMA: Schema = {
  type: Type.OBJECT,
  properties: {
    conversationalResponse: { 
      type: Type.STRING, 
      description: "Respuesta en lenguaje natural al usuario explicando los cambios o respondiendo su duda." 
    },
    updatedPlan: {
      ...PLAN_SCHEMA,
      nullable: true,
      description: "Objeto del plan completo actualizado SOLO si el usuario solicitó cambios explícitos."
    }
  },
  required: ["conversationalResponse"]
};

/**
 * Step 1: Analyze the document to find the Objective and Bloom Level.
 */
async function analyzeBloomLevel(docText: string): Promise<{ objective: string, level: number }> {
  try {
    const model = "gemini-2.5-flash";
    const response = await ai.models.generateContent({
      model: model,
      contents: `Analiza el siguiente texto de una planeación didáctica.
      TU OBJETIVO: Encontrar el "Objetivo General" o "Propósito de la Asignatura" y determinar su Nivel de Taxonomía de Bloom (1 al 6).
      
      Niveles:
      1. Recordar (Memorizar, listar)
      2. Comprender (Explicar, resumir)
      3. Aplicar (Usar, calcular, ejecutar)
      4. Analizar (Diferenciar, organizar, auditar)
      5. Evaluar (Juzgar, criticar, defender)
      6. Crear (Diseñar, construir, planear)

      Si no encuentras un objetivo explícito, infiérelo por el nombre de la materia y asume Nivel 3 (Aplicar) como base mínima para universidad.

      TEXTO:
      ${docText.substring(0, 15000)}`, // Analyze first 15k chars usually contains the header/objective
      config: {
        responseMimeType: "application/json",
        responseSchema: BLOOM_ANALYSIS_SCHEMA
      }
    });

    if (response.text) {
      const data = JSON.parse(response.text);
      return { objective: data.objectiveFound || "No detectado", level: data.bloomLevel || 3 };
    }
    return { objective: "No detectado", level: 3 };
  } catch (error) {
    console.warn("Could not analyze bloom level, defaulting to 3", error);
    return { objective: "No detectado", level: 3 };
  }
}

export async function generatePedagogicalPlan(docText: string): Promise<GeneratedPlan> {
  try {
    // 1. Analyze Bloom Level Cap
    const analysis = await analyzeBloomLevel(docText);
    const { objective, level } = analysis;

    console.log(`Detected Objective: ${objective}, Level: ${level}`);

    // 2. Build the System Prompt based on the Level Cap
    let instructionalPrompt = `
      Actúa como un Experto en Diseño Instruccional de Nivel Superior y Especialista en Pedagogía "Anti-Plagio".
      Tu objetivo es completar las hojas de planeación didáctica detectando temas vacíos.

      REGLA DE ORO (NIVEL DE BLOOM):
      El Objetivo General detectado es: "${objective}".
      Esto corresponde al Nivel Bloom: ${level}.
      
      ESTE NIVEL ES EL "TOPE" (CEILING) PARA TUS ACTIVIDADES.
      - Las actividades NO deben exceder significativamente el Nivel ${level}, pero deben llegar a él.
      - Si el nivel es bajo (1 o 2), debes proponer actividades que al menos toquen el Nivel 3 (Aplicar) para cumplir con el requisito "Anti-Plagio", justificando que la simple memorización no evita el uso de IA.
    `;

    // Append constraints based on level
    if (level <= 2) {
      instructionalPrompt += `
      ATENCIÓN: El objetivo es de nivel bajo (${level}). Para evitar plagio con IA en tareas de "Resumen" o "Definición", diseña actividades de APLICACIÓN CONTROLADA (Nivel 3) o ANÁLISIS GUIADO (Nivel 4). Ejemplo: En lugar de "Definir concepto", usa "Identificar error en definición generada por IA".
      `;
    } else {
      instructionalPrompt += `
      Diseña actividades que reten al estudiante en los niveles 3, 4, hasta llegar al ${level}.
      Prioriza:
      - Aprendizaje Vivencial (Auditorías, Campo).
      - Retos en Tiempo Real (Simulaciones).
      - Defensa Oral.
      `;
    }

    instructionalPrompt += `
      INSTRUCCIONES DE LLENADO:
      1. Analiza el texto del DOCX. Identifica filas de "Temas y Subtemas" que carecen de actividades.
      2. ESTRATEGIAS: Alineadas al Nivel ${level}.
      3. ACTIVIDADES: Secuencia (Inicio, Desarrollo, Cierre). Desarrollo "Anti-Comodidad".
      4. EVALUACIÓN: Acorde al nivel de exigencia.
    `;

    const model = "gemini-3-pro-preview"; 
    
    const response = await ai.models.generateContent({
      model: model,
      contents: `Completa la planeación basándote en el texto proporcionado.
      
      TEXTO DEL DOCUMENTO:
      ${docText.substring(0, 30000)}`,
      config: {
        systemInstruction: instructionalPrompt,
        responseMimeType: "application/json",
        responseSchema: PLAN_SCHEMA,
        thinkingConfig: { thinkingBudget: 16384 } 
      }
    });

    if (response.text) {
      const plan = JSON.parse(response.text);
      return {
        ...plan,
        detectedObjective: objective,
        bloomLevel: level
      };
    }
    throw new Error("No response generated from plan model");
  } catch (error) {
    console.error("Error generating plan:", error);
    throw error;
  }
}

export async function generateBibliography(subject: string): Promise<BibliographyItem[]> {
  try {
    const model = "gemini-2.5-flash"; 
    const currentYear = new Date().getFullYear();
    const startYear = currentYear - 5;

    const response = await ai.models.generateContent({
      model: model,
      contents: `Actúa como un Bibliotecario Experto. Realiza una búsqueda en internet enfocada en tiendas de libros (Amazon Books, Google Books) y repositorios académicos para el tema: "${subject}".
      
      TAREA: Encuentra 3 referencias bibliográficas.
      
      REGLAS ESTRICTAS:
      1. ANTIGÜEDAD: Solo libros o artículos publicados entre ${startYear} y ${currentYear}. (Últimos 5 años).
      2. FORMATO: APA 7.
      3. FUENTES: Prioriza libros disponibles comercialmente en Amazon/Google Books y papers recientes.
      
      Retorna SOLO el JSON.`,
      config: {
        tools: [{ googleSearch: {} }],
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.ARRAY,
          items: {
            type: Type.OBJECT,
            properties: {
              reference: { type: Type.STRING, description: "Cita completa en APA 7 (Autor, Año, Título, Fuente/Editorial, URL si aplica)" }
            }
          }
        }
      }
    });

    if (response.text) {
      return JSON.parse(response.text);
    }
    return [];
  } catch (error) {
    console.error("Error generating bibliography:", error);
    return [
      { reference: "No se pudieron obtener referencias en tiempo real. Verifique su conexión." }
    ];
  }
}

export async function refinePlanWithChat(
  currentPlan: GeneratedPlan, 
  userMessage: string, 
  history: ChatMessage[]
): Promise<{ response: string; updatedPlan?: GeneratedPlan }> {
  try {
    const model = "gemini-2.5-flash"; 

    const historyContext = history.map(msg => `${msg.role === 'user' ? 'Usuario' : 'PedagogoAI'}: ${msg.content}`).join('\n');
    
    const prompt = `
    CONTEXTO DE LA PLANEACIÓN ACTUAL (JSON):
    ${JSON.stringify(currentPlan, null, 2)}
    
    OBJETIVO DETECTADO (NIVEL BLOOM ${currentPlan.bloomLevel || '?'}):
    "${currentPlan.detectedObjective || 'No especificado'}"

    HISTORIAL DE CHAT:
    ${historyContext}

    MENSAJE ACTUAL DEL USUARIO:
    "${userMessage}"

    TAREA:
    Eres un experto en pedagogía. El usuario quiere discutir o modificar la planeación.
    1. Si pide CAMBIOS, genera un "updatedPlan" completo. Mantén la coherencia con el nivel Bloom del objetivo general (${currentPlan.bloomLevel}) a menos que el usuario pida explícitamente aumentarlo o disminuirlo.
    2. Si solo conversa, deja "updatedPlan" null.
    `;

    const response = await ai.models.generateContent({
      model: model,
      contents: prompt,
      config: {
        responseMimeType: "application/json",
        responseSchema: CHAT_RESPONSE_SCHEMA
      }
    });

    if (response.text) {
      const result = JSON.parse(response.text);
      // Ensure we preserve the metadata if the model drops it
      if (result.updatedPlan) {
        result.updatedPlan.detectedObjective = currentPlan.detectedObjective;
        result.updatedPlan.bloomLevel = currentPlan.bloomLevel;
      }
      return {
        response: result.conversationalResponse,
        updatedPlan: result.updatedPlan || undefined
      };
    }
    throw new Error("No response from chat model");
  } catch (error) {
    console.error("Error in chat refinement:", error);
    return { response: "Lo siento, tuve un problema procesando tu solicitud. Por favor intenta de nuevo." };
  }
}