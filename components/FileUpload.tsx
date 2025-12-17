import React, { useRef } from 'react';
import { Upload, FileText, ShieldAlert } from 'lucide-react';

interface FileUploadProps {
  onFileSelect: (file: File, text: string) => void;
  disabled: boolean;
}

declare global {
  interface Window {
    mammoth: any;
  }
}

const FileUpload: React.FC<FileUploadProps> = ({ onFileSelect, disabled }) => {
  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (window.mammoth) {
      const reader = new FileReader();
      reader.onload = async (event) => {
        const arrayBuffer = event.target?.result;
        try {
          const result = await window.mammoth.extractRawText({ arrayBuffer: arrayBuffer });
          onFileSelect(file, result.value);
        } catch (error) {
          console.error("Error parsing docx", error);
          alert("Error al leer el archivo DOCX. Asegúrate de que no esté dañado.");
        }
      };
      reader.readAsArrayBuffer(file);
    } else {
      alert("La librería de lectura de archivos no está lista. Recarga la página.");
    }
  };

  return (
    <div className="w-full max-w-xl mx-auto">
      <div 
        onClick={() => !disabled && fileInputRef.current?.click()}
        className={`group relative border-2 border-dashed rounded-xl p-10 text-center cursor-pointer transition-all duration-300
          ${disabled ? 'opacity-50 cursor-not-allowed border-gray-300 bg-gray-100' : 'border-indigo-400 hover:border-indigo-600 hover:bg-indigo-50 bg-white shadow-lg hover:shadow-xl'}
        `}
      >
        <input 
          type="file" 
          ref={fileInputRef} 
          onChange={handleFileChange} 
          accept=".docx" 
          className="hidden" 
          disabled={disabled}
        />
        <div className="flex flex-col items-center gap-4">
          <div className="p-5 bg-indigo-600 text-white rounded-full shadow-lg group-hover:scale-110 transition-transform">
            <Upload size={36} />
          </div>
          <div className="space-y-2">
            <h3 className="text-xl font-bold text-gray-900">Subir Archivo de Planeación (DOCX)</h3>
            <p className="text-gray-600 text-sm max-w-sm mx-auto">
              Sube tu formato de Word. Identificaremos filas vacías y las llenaremos automáticamente directamente en el archivo.
            </p>
          </div>
          
          <div className="flex flex-col sm:flex-row items-center gap-3 mt-4 text-xs text-gray-500">
             <div className="flex items-center gap-1 bg-gray-100 px-3 py-1.5 rounded-full">
                <FileText size={14} />
                <span>Formato .docx</span>
             </div>
             <div className="flex items-center gap-1 bg-amber-50 text-amber-700 px-3 py-1.5 rounded-full border border-amber-200">
                <ShieldAlert size={14} />
                <span>Modo Anti-IA Activo</span>
             </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default FileUpload;