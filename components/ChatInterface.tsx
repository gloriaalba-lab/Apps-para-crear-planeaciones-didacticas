import React, { useState, useRef, useEffect } from 'react';
import { Send, Bot, User, Sparkles, RefreshCw } from 'lucide-react';
import { GeneratedPlan, ChatMessage } from '../types';
import { refinePlanWithChat } from '../services/geminiService';

interface ChatInterfaceProps {
  plan: GeneratedPlan;
  onPlanUpdate: (newPlan: GeneratedPlan) => void;
}

const ChatInterface: React.FC<ChatInterfaceProps> = ({ plan, onPlanUpdate }) => {
  const [messages, setMessages] = useState<ChatMessage[]>([
    { role: 'model', content: 'Hola. He generado tu planeación "Anti-Plagio". ¿Te gustaría ajustar alguna actividad, aumentar la dificultad o cambiar alguna estrategia?' }
  ]);
  const [input, setInput] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const messagesEndRef = useRef<HTMLDivElement>(null);

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  };

  useEffect(() => {
    scrollToBottom();
  }, [messages]);

  const handleSend = async () => {
    if (!input.trim() || isLoading) return;

    const userMsg: ChatMessage = { role: 'user', content: input };
    setMessages(prev => [...prev, userMsg]);
    setInput('');
    setIsLoading(true);

    try {
      const result = await refinePlanWithChat(plan, userMsg.content, messages);
      
      const botMsg: ChatMessage = { role: 'model', content: result.response };
      setMessages(prev => [...prev, botMsg]);

      if (result.updatedPlan) {
        onPlanUpdate(result.updatedPlan);
        // Add a system notice about the update
        setMessages(prev => [...prev, { 
            role: 'model', 
            content: '✅ He actualizado la tabla de planeación con los cambios solicitados.' 
        }]);
      }
    } catch (error) {
      console.error("Chat error", error);
      setMessages(prev => [...prev, { role: 'model', content: 'Lo siento, hubo un error al procesar tu solicitud.' }]);
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="bg-white rounded-xl shadow-lg border border-slate-200 flex flex-col h-[500px]">
      {/* Header */}
      <div className="bg-indigo-600 text-white p-4 rounded-t-xl flex items-center gap-3">
        <div className="p-2 bg-indigo-500 rounded-lg">
          <Bot size={20} />
        </div>
        <div>
          <h3 className="font-bold">Asistente Pedagógico</h3>
          <p className="text-xs text-indigo-200">Puedo modificar la planeación por ti</p>
        </div>
      </div>

      {/* Messages */}
      <div className="flex-1 overflow-y-auto p-4 space-y-4 bg-slate-50">
        {messages.map((msg, idx) => (
          <div 
            key={idx} 
            className={`flex items-start gap-3 ${msg.role === 'user' ? 'flex-row-reverse' : ''}`}
          >
            <div className={`
              w-8 h-8 rounded-full flex items-center justify-center flex-shrink-0
              ${msg.role === 'user' ? 'bg-slate-200 text-slate-600' : 'bg-indigo-100 text-indigo-600'}
            `}>
              {msg.role === 'user' ? <User size={16} /> : <Sparkles size={16} />}
            </div>
            <div className={`
              max-w-[80%] rounded-2xl px-4 py-3 text-sm leading-relaxed shadow-sm
              ${msg.role === 'user' 
                ? 'bg-indigo-600 text-white rounded-tr-none' 
                : 'bg-white text-slate-700 border border-slate-200 rounded-tl-none'}
            `}>
              {msg.content}
            </div>
          </div>
        ))}
        {isLoading && (
          <div className="flex items-start gap-3">
            <div className="w-8 h-8 rounded-full bg-indigo-100 text-indigo-600 flex items-center justify-center">
              <RefreshCw size={16} className="animate-spin" />
            </div>
            <div className="bg-white text-slate-500 border border-slate-200 rounded-2xl rounded-tl-none px-4 py-3 text-sm shadow-sm">
              Pensando y ajustando el plan...
            </div>
          </div>
        )}
        <div ref={messagesEndRef} />
      </div>

      {/* Input */}
      <div className="p-4 border-t border-slate-200 bg-white rounded-b-xl">
        <div className="flex items-center gap-2">
          <input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && handleSend()}
            placeholder="Ej: Haz la actividad 3 más difícil..."
            className="flex-1 px-4 py-2 border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-transparent text-sm"
            disabled={isLoading}
          />
          <button
            onClick={handleSend}
            disabled={isLoading || !input.trim()}
            className="p-2 bg-indigo-600 text-white rounded-lg hover:bg-indigo-700 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
          >
            <Send size={18} />
          </button>
        </div>
      </div>
    </div>
  );
};

export default ChatInterface;