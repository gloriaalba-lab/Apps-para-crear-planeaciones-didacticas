import React from 'react';
import { GeneratedPlan } from '../types';
import { CheckCircle, BookOpen, Layers, Award, FileText, Target, BarChart3, FileDown } from 'lucide-react';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';

interface PlanViewerProps {
  plan: GeneratedPlan;
  onDownloadDocx: () => void;
}

const PlanViewer: React.FC<PlanViewerProps> = ({ plan, onDownloadDocx }) => {

  const handleDownloadPDF = () => {
    const doc = new jsPDF();

    // Título
    doc.setFont("times", "bold");
    doc.setFontSize(16);
    doc.text(`Planeación Didáctica: ${plan.subject}`, 14, 20);
    
    doc.setFontSize(10);
    doc.setFont("times", "normal");
    doc.text("Generado por PedagogoAI - Anti-Plagio Edition", 14, 26);
    
    if (plan.detectedObjective) {
        const splitObj = doc.splitTextToSize(`Objetivo: ${plan.detectedObjective} (Nivel Bloom: ${plan.bloomLevel})`, 180);
        doc.text(splitObj, 14, 32);
    }

    // Tabla de Actividades
    autoTable(doc, {
      startY: plan.detectedObjective ? 45 : 35,
      head: [['Tema', 'Estrategia', 'Actividad', 'Recursos', 'Evaluación', 'Evidencia']],
      body: plan.activities.map(item => [
        item.topic,
        item.strategy,
        item.activity,
        item.resources,
        item.evaluation,
        item.evidence
      ]),
      styles: { font: "times", fontSize: 9, cellPadding: 3 },
      headStyles: { fillColor: [79, 70, 229], textColor: 255, fontStyle: 'bold' }, // Indigo-600
      columnStyles: {
        0: { cellWidth: 25 }, // Tema
        1: { cellWidth: 25 }, // Estrategia
        2: { cellWidth: 'auto' }, // Actividad (flexible)
        3: { cellWidth: 25 }, // Recursos
        4: { cellWidth: 25 }, // Evaluación
        5: { cellWidth: 25 }  // Evidencia
      },
      theme: 'grid'
    });

    // Obtener la posición Y final de la tabla
    // @ts-ignore - lastAutoTable property exists in jspdf-autotable
    const finalY = doc.lastAutoTable.finalY || 40;

    // Bibliografía
    doc.setFont("times", "bold");
    doc.setFontSize(12);
    doc.text("Bibliografía Sugerida", 14, finalY + 15);

    doc.setFont("times", "normal");
    doc.setFontSize(10);
    let yPos = finalY + 22;

    plan.bibliography.forEach((bib) => {
        // Dividir texto largo en líneas
        const lines = doc.splitTextToSize(`• ${bib.reference}`, 180);
        doc.text(lines, 14, yPos);
        yPos += (lines.length * 5) + 2;
    });

    doc.save(`Planeacion_${plan.subject.replace(/\s+/g, '_')}.pdf`);
  };

  return (
    <div className="space-y-8 animate-fade-in pb-10">
      
      {/* Bloom Level Indicator */}
      {plan.bloomLevel && (
        <div className="bg-gradient-to-r from-slate-800 to-indigo-900 rounded-xl p-4 text-white shadow-md flex flex-col md:flex-row gap-4 items-start md:items-center justify-between">
          <div className="flex-1">
             <div className="flex items-center gap-2 mb-1">
                <Target className="text-emerald-400" size={18} />
                <span className="text-xs font-bold uppercase tracking-wider text-emerald-400">Objetivo Detectado</span>
             </div>
             <p className="text-sm text-slate-200 italic">"{plan.detectedObjective}"</p>
          </div>
          <div className="flex items-center gap-3 bg-white/10 px-4 py-2 rounded-lg backdrop-blur-sm border border-white/20">
             <BarChart3 className="text-indigo-300" size={20} />
             <div>
                <p className="text-xs text-indigo-200">Nivel Bloom Tope</p>
                <div className="flex items-baseline gap-1">
                    <span className="text-xl font-bold">{plan.bloomLevel}</span>
                    <span className="text-xs text-slate-300">/ 6</span>
                </div>
             </div>
          </div>
        </div>
      )}

      <div className="bg-white rounded-xl shadow-lg border border-slate-200 overflow-hidden">
        <div className="bg-slate-800 text-white p-6 border-b border-slate-700">
          <div className="flex items-center gap-3">
            <BookOpen className="text-emerald-400" />
            <h2 className="text-2xl font-bold">{plan.subject}</h2>
          </div>
          <p className="text-slate-400 mt-2">Propuesta de Diseño Instruccional Anti-Plagio</p>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="text-xs text-slate-500 uppercase bg-slate-50 border-b">
              <tr>
                <th className="px-6 py-4 font-bold">Tema</th>
                <th className="px-6 py-4 font-bold w-1/5">Estrategia</th>
                <th className="px-6 py-4 font-bold w-1/4">Actividad (Vivencial)</th>
                <th className="px-6 py-4 font-bold">Recursos</th>
                <th className="px-6 py-4 font-bold">Evaluación</th>
                <th className="px-6 py-4 font-bold">Evidencia</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {plan.activities.map((item, idx) => (
                <tr key={idx} className="hover:bg-slate-50 transition-colors">
                  <td className="px-6 py-4 font-medium text-slate-900">{item.topic}</td>
                  <td className="px-6 py-4 text-indigo-600 font-medium">
                    <span className="flex items-start gap-2">
                        <Layers size={14} className="mt-1 flex-shrink-0" />
                        {item.strategy}
                    </span>
                  </td>
                  <td className="px-6 py-4 text-slate-700 leading-relaxed bg-amber-50/50">
                    {item.activity}
                  </td>
                  <td className="px-6 py-4 text-slate-600">{item.resources}</td>
                  <td className="px-6 py-4 text-slate-600">{item.evaluation}</td>
                  <td className="px-6 py-4 text-emerald-700 font-medium bg-emerald-50/30 border-l-2 border-emerald-400">
                    <span className="flex items-start gap-2">
                        <Award size={14} className="mt-1 flex-shrink-0" />
                        {item.evidence}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <div className="bg-white rounded-xl shadow-md border border-slate-200 p-6">
        <h3 className="text-lg font-bold text-slate-800 mb-4 flex items-center gap-2">
          <CheckCircle className="text-blue-500" size={20} />
          Bibliografía Generada (Google Search)
        </h3>
        <ul className="space-y-3">
          {plan.bibliography.map((bib, idx) => (
            <li key={idx} className="text-slate-600 text-sm pl-4 border-l-4 border-slate-300">
              {bib.reference}
            </li>
          ))}
        </ul>
      </div>

      <div className="flex flex-col sm:flex-row justify-end gap-4 pt-4">
        <button 
          onClick={onDownloadDocx}
          className="flex items-center justify-center gap-2 px-6 py-3 rounded-xl bg-emerald-600 text-white font-semibold hover:bg-emerald-700 transition-all shadow-lg hover:shadow-xl transform hover:-translate-y-0.5"
        >
          <FileDown size={20} />
          Descargar DOCX Editado
        </button>

        <button 
          onClick={handleDownloadPDF}
          className="flex items-center justify-center gap-2 px-6 py-3 rounded-xl bg-slate-800 text-white font-semibold hover:bg-slate-900 transition-all shadow-lg hover:shadow-xl transform hover:-translate-y-0.5"
        >
          <FileText size={20} />
          Descargar Tabla en PDF
        </button>
      </div>
    </div>
  );
};

export default PlanViewer;