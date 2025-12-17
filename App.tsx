import React, { useState } from 'react';
import { GeneratedPlan, AppState } from './types';
import FileUpload from './components/FileUpload';
import PlanViewer from './components/PlanViewer';
import ChatInterface from './components/ChatInterface';
import { generatePedagogicalPlan, generateBibliography } from './services/geminiService';
import { generateModifiedDocx } from './utils/docxModifier';
import { Download, Terminal, BrainCircuit, Loader2, Sparkles, AlertTriangle, FileDown } from 'lucide-react';

const App: React.FC = () => {
  const [state, setState] = useState<AppState>(AppState.IDLE);
  const [plan, setPlan] = useState<GeneratedPlan | null>(null);
  const [originalFile, setOriginalFile] = useState<File | null>(null);
  const [fileName, setFileName] = useState<string>("");
  const [errorMsg, setErrorMsg] = useState<string>("");

  const handleFileSelect = async (file: File, text: string) => {
    setOriginalFile(file);
    setFileName(file.name);
    setErrorMsg("");
    
    // Safety check for API Key
    if (!process.env.API_KEY) {
        setErrorMsg("Error: API_KEY environment variable is not set.");
        return;
    }

    try {
      setState(AppState.ANALYZING_DOC);
      // 1. Generate the core plan (Uses Thinking Model)
      const partialPlan = await generatePedagogicalPlan(text);
      
      setState(AppState.FETCHING_BIBLIOGRAPHY);
      // 2. Fetch real bibliography (Uses Search Tool)
      const bibliography = await generateBibliography(partialPlan.subject);

      const fullPlan: GeneratedPlan = {
        ...partialPlan,
        bibliography
      };

      setPlan(fullPlan);
      setState(AppState.COMPLETE);

    } catch (error) {
      console.error(error);
      setState(AppState.ERROR);
      setErrorMsg("Ocurrió un error al procesar tu documento con Gemini. Por favor intenta de nuevo.");
    }
  };

  const handleDownloadDocx = async () => {
    if (!plan || !originalFile) return;
    
    try {
      // Use the new browser-side modifier
      const blob = await generateModifiedDocx(originalFile, plan);
      
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `Planeacion_Completa_${plan.subject.replace(/\s+/g, '_')}.docx`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    } catch (e) {
      console.error(e);
      alert("Error al generar el archivo DOCX. Intenta de nuevo.");
    }
  };

  const handlePlanUpdate = (newPlan: GeneratedPlan) => {
    // Preserve bibliography if the update didn't include it (though schema suggests it might)
    // The chat update returns a full GeneratedPlan-like structure but without bib usually unless requested.
    // However, our chat schema includes the full structure. Let's merge carefully.
    setPlan(prev => {
        if (!prev) return newPlan;
        return {
            ...newPlan,
            // If the chat didn't return bibliography (it might be empty in the schema fallback), keep the old one
            bibliography: (newPlan.bibliography && newPlan.bibliography.length > 0) ? newPlan.bibliography : prev.bibliography
        };
    });
  };

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col">
      {/* Header */}
      <header className="bg-white border-b border-slate-200 sticky top-0 z-10">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <div className="bg-indigo-600 p-2 rounded-lg text-white">
              <BrainCircuit size={24} />
            </div>
            <div>
              <h1 className="text-xl font-bold text-slate-900 leading-none">PedagogoAI</h1>
              <span className="text-xs text-indigo-600 font-medium">Anti-Plagio Edition</span>
            </div>
          </div>
          <div className="flex items-center gap-4 text-sm text-slate-500">
            <span className="hidden md:inline">Potenciado por Gemini 3 Pro & 2.5 Flash</span>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-grow max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 w-full">
        
        {/* Intro */}
        {state === AppState.IDLE && (
          <div className="text-center max-w-2xl mx-auto mb-12">
            <h2 className="text-3xl font-bold text-slate-900 mb-4">
              Automatiza tu Diseño Instruccional
            </h2>
            <p className="text-lg text-slate-600 mb-8">
              Sube tu planeación vacía. Nuestra IA analizará los temas y diseñará actividades 
              <span className="font-semibold text-indigo-600"> vivenciales, prácticas y a prueba de plagio</span>.
            </p>
            <FileUpload onFileSelect={handleFileSelect} disabled={false} />
          </div>
        )}

        {/* Processing States */}
        {(state === AppState.ANALYZING_DOC || state === AppState.GENERATING_PLAN || state === AppState.FETCHING_BIBLIOGRAPHY) && (
          <div className="max-w-xl mx-auto text-center py-20">
             <div className="relative w-24 h-24 mx-auto mb-8">
                <div className="absolute inset-0 rounded-full border-4 border-indigo-100"></div>
                <div className="absolute inset-0 rounded-full border-4 border-indigo-600 border-t-transparent animate-spin"></div>
                <div className="absolute inset-0 flex items-center justify-center text-indigo-600">
                    <Sparkles size={32} className="animate-pulse" />
                </div>
             </div>
             
             <h3 className="text-xl font-semibold text-slate-800 mb-2">
               {state === AppState.ANALYZING_DOC && "Leyendo tu documento..."}
               {state === AppState.GENERATING_PLAN && "Pensando estrategias pedagógicas..."}
               {state === AppState.FETCHING_BIBLIOGRAPHY && "Investigando bibliografía actual..."}
             </h3>
             <p className="text-slate-500">
                Usando Gemini 3 Pro (Thinking Mode) para maximizar la calidad didáctica.
             </p>
          </div>
        )}

        {/* Error State */}
        {state === AppState.ERROR && (
           <div className="max-w-xl mx-auto bg-red-50 border border-red-200 rounded-xl p-6 text-center">
              <AlertTriangle className="mx-auto text-red-500 mb-4" size={48} />
              <h3 className="text-lg font-bold text-red-700 mb-2">Algo salió mal</h3>
              <p className="text-red-600 mb-6">{errorMsg}</p>
              <button 
                onClick={() => setState(AppState.IDLE)}
                className="bg-white border border-red-300 text-red-700 px-4 py-2 rounded-lg hover:bg-red-50 transition-colors"
              >
                Intentar de nuevo
              </button>
           </div>
        )}

        {/* Results */}
        {state === AppState.COMPLETE && plan && (
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
             {/* Left Column: Plan Viewer (2/3 width on large screens) */}
             <div className="lg:col-span-2 space-y-8">
                 <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 bg-indigo-900 text-white p-6 rounded-xl shadow-lg">
                    <div>
                       <h2 className="text-2xl font-bold">Planeación Generada</h2>
                       <p className="text-indigo-200 text-sm mt-1">
                          Basado en el archivo: {fileName}
                       </p>
                    </div>
                    <div className="flex gap-3">
                       <button 
                         onClick={() => setState(AppState.IDLE)}
                         className="px-3 py-2 rounded-lg bg-indigo-800 hover:bg-indigo-700 text-indigo-100 text-xs font-medium transition-colors"
                       >
                         Reiniciar
                       </button>
                       <button 
                         onClick={handleDownloadDocx}
                         className="flex items-center gap-2 px-4 py-2 rounded-lg bg-emerald-500 text-white font-bold hover:bg-emerald-600 transition-colors shadow-sm ring-2 ring-emerald-300 ring-offset-2 ring-offset-indigo-900 text-sm"
                       >
                         <FileDown size={16} />
                         Descargar DOCX
                       </button>
                    </div>
                 </div>

                 <PlanViewer plan={plan} onDownloadDocx={handleDownloadDocx} />
                 
                 <div className="bg-amber-50 border border-amber-200 rounded-xl p-6 text-amber-800 text-sm">
                    <strong>Nota:</strong> El archivo descargado mantendrá tu formato original, rellenando solo las celdas vacías con letra 
                    <span className="font-semibold"> Times New Roman 12</span>.
                 </div>
             </div>

             {/* Right Column: Chat (1/3 width, sticky) */}
             <div className="lg:col-span-1">
                <div className="sticky top-24">
                   <ChatInterface plan={plan} onPlanUpdate={handlePlanUpdate} />
                   <div className="mt-4 text-xs text-slate-400 text-center">
                      El asistente puede modificar la tabla automáticamente si se lo pides.
                   </div>
                </div>
             </div>
          </div>
        )}
      </main>
    </div>
  );
};

export default App;