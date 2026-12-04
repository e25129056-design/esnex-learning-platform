import { useState } from "react";
import API from "../../api/axios";

export default function QuizCreator({ courseId, sectionId, quiz, onSave, onCancel }) {
  const [formData, setFormData] = useState({
    title: "",
    description: "",
    duration: 30,
    totalMarks: 100,
    passingScore: 50,
    quizCategory: "quiz",
    instructions: "",
    randomizeQuestions: true,
    autoSubmit: true,
    retakeRules: {
      allowRetake: true,
      maxAttempts: 3,
      retakeDelay: 0,
    },
    questions: [],
    ...quiz,
  });

  const [activeTab, setActiveTab] = useState("settings"); // settings, questions
  const [isSaving, setIsSaving] = useState(false);

  const updateField = (field, value) => {
    setFormData(prev => ({ ...prev, [field]: value }));
  };

  const updateNestedField = (parent, field, value) => {
    setFormData(prev => ({
      ...prev,
      [parent]: { ...prev[parent], [field]: value }
    }));
  };

  const addQuestion = () => {
    const newQuestion = {
      part: "A",
      type: "mcq",
      question: "",
      options: ["", "", "", ""],
      correctAnswer: "",
    };
    updateField("questions", [...formData.questions, newQuestion]);
  };

  const updateQuestion = (index, field, value) => {
    const questions = [...formData.questions];
    questions[index] = { ...questions[index], [field]: value };
    updateField("questions", questions);
  };

  const updateOption = (qIdx, oIdx, value) => {
    const questions = [...formData.questions];
    const options = [...questions[qIdx].options];
    options[oIdx] = value;
    questions[qIdx].options = options;
    updateField("questions", questions);
  };

  const removeQuestion = (index) => {
    updateField("questions", formData.questions.filter((_, i) => i !== index));
  };

  const handleSave = async () => {
    if (!formData.title) return alert("Quiz title is required");
    
    setIsSaving(true);
    try {
      let res;
      if (formData._id) {
        res = await API.put(`/quizzes/${formData._id}`, formData);
      } else {
        res = await API.post("/quizzes/course-section", {
          ...formData,
          courseId,
          sectionId,
        });
      }
      onSave(res.data.quiz);
    } catch (err) {
      console.error("Quiz save error:", err);
      alert("Failed to save quiz");
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[200] flex items-center justify-center bg-foundation/95 backdrop-blur-3xl p-4 md:p-8">
      <div className="w-full max-w-5xl h-full max-h-[85vh] bg-surface border border-border rounded-[40px] shadow-2xl flex flex-col overflow-hidden">
        {/* Header */}
        <div className="p-8 border-b border-border flex items-center justify-between bg-foundation/30">
          <div>
            <h3 className="text-xl font-black italic uppercase text-text-primary tracking-tightest">Quiz Engine Configuration</h3>
            <p className="text-[10px] text-text-muted uppercase tracking-widest mt-1 italic">Building assessment node for section {sectionId}</p>
          </div>
          <div className="flex items-center gap-4">
             <button onClick={() => setActiveTab("settings")} className={`px-6 py-2 rounded-xl text-[10px] font-black uppercase tracking-widest transition-all ${activeTab === 'settings' ? 'bg-primary text-white' : 'text-text-muted hover:bg-foundation'}`}>Settings</button>
             <button onClick={() => setActiveTab("questions")} className={`px-6 py-2 rounded-xl text-[10px] font-black uppercase tracking-widest transition-all ${activeTab === 'questions' ? 'bg-primary text-white' : 'text-text-muted hover:bg-foundation'}`}>Questions ({formData.questions.length})</button>
             <div className="w-px h-6 bg-border mx-2"></div>
             <button onClick={onCancel} className="w-10 h-10 rounded-xl bg-surface border border-border flex items-center justify-center text-text-muted hover:text-error transition-all">✕</button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-10 custom-scrollbar">
          {activeTab === "settings" ? (
            <div className="max-w-3xl mx-auto space-y-10">
              <div className="grid md:grid-cols-2 gap-8">
                <div className="space-y-2">
                  <label className="text-[10px] font-black text-text-muted uppercase tracking-widest">Quiz Title</label>
                  <input value={formData.title} onChange={(e) => updateField("title", e.target.value)} className="w-full px-6 py-4 bg-foundation border border-border rounded-xl font-black text-xs uppercase" />
                </div>
                <div className="space-y-2">
                  <label className="text-[10px] font-black text-text-muted uppercase tracking-widest">Category</label>
                  <select value={formData.quizCategory} onChange={(e) => updateField("quizCategory", e.target.value)} className="w-full px-6 py-4 bg-foundation border border-border rounded-xl font-black text-xs uppercase">
                    <option value="quiz">Regular Quiz</option>
                    <option value="mock-test">Mock Test</option>
                    <option value="monthly-exam">Monthly Exam</option>
                  </select>
                </div>
                <div className="space-y-2">
                  <label className="text-[10px] font-black text-text-muted uppercase tracking-widest">Duration (Minutes)</label>
                  <input type="number" value={formData.duration} onChange={(e) => updateField("duration", Number(e.target.value))} className="w-full px-6 py-4 bg-foundation border border-border rounded-xl font-black text-xs" />
                </div>
                <div className="space-y-2">
                  <label className="text-[10px] font-black text-text-muted uppercase tracking-widest">Passing Score (%)</label>
                  <input type="number" value={formData.passingScore} onChange={(e) => updateField("passingScore", Number(e.target.value))} className="w-full px-6 py-4 bg-foundation border border-border rounded-xl font-black text-xs" />
                </div>
              </div>
              <div className="space-y-2">
                <label className="text-[10px] font-black text-text-muted uppercase tracking-widest">Instructions</label>
                <textarea value={formData.instructions} onChange={(e) => updateField("instructions", e.target.value)} rows={3} className="w-full px-6 py-4 bg-foundation border border-border rounded-xl font-bold text-xs" />
              </div>
              
              <div className="grid md:grid-cols-2 gap-8 pt-6 border-t border-border">
                <div className="flex items-center gap-4">
                  <input type="checkbox" id="random" checked={formData.randomizeQuestions} onChange={(e) => updateField("randomizeQuestions", e.target.checked)} className="w-5 h-5 rounded border-border" />
                  <label htmlFor="random" className="text-[10px] font-black uppercase tracking-widest text-text-primary">Randomize Questions</label>
                </div>
                <div className="flex items-center gap-4">
                  <input type="checkbox" id="auto" checked={formData.autoSubmit} onChange={(e) => updateField("autoSubmit", e.target.checked)} className="w-5 h-5 rounded border-border" />
                  <label htmlFor="auto" className="text-[10px] font-black uppercase tracking-widest text-text-primary">Auto-submit on time up</label>
                </div>
              </div>
            </div>
          ) : (
            <div className="max-w-4xl mx-auto space-y-8">
              {formData.questions.map((q, qIdx) => (
                <div key={qIdx} className="p-8 bg-foundation border border-border rounded-3xl space-y-6 relative group">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-4">
                      <span className="w-8 h-8 rounded-lg bg-surface border border-border flex items-center justify-center text-[10px] font-black italic">{qIdx + 1}</span>
                      <select value={q.type} onChange={(e) => updateQuestion(qIdx, "type", e.target.value)} className="bg-transparent border-none focus:ring-0 text-[10px] font-black uppercase tracking-widest text-primary italic">
                        <option value="mcq">Multiple Choice</option>
                        <option value="theory">Theory / AI Marked</option>
                        <option value="math">Mathematical</option>
                      </select>
                    </div>
                    <button onClick={() => removeQuestion(qIdx)} className="text-error opacity-0 group-hover:opacity-100 transition-opacity">✕</button>
                  </div>
                  
                  <textarea value={q.question} onChange={(e) => updateQuestion(qIdx, "question", e.target.value)} placeholder="Enter Question Content..." rows={2} className="w-full bg-transparent border-none focus:ring-0 font-bold text-sm text-text-primary p-0" />
                  
                  {q.type === "mcq" && (
                    <div className="grid md:grid-cols-2 gap-4 pt-4">
                      {q.options.map((opt, oIdx) => (
                        <div key={oIdx} className="flex items-center gap-3 p-3 bg-surface border border-border rounded-xl">
                          <input 
                            type="radio" 
                            name={`correct-${qIdx}`} 
                            checked={q.correctAnswer === opt && opt !== ""} 
                            onChange={() => updateQuestion(qIdx, "correctAnswer", opt)}
                            className="w-4 h-4 border-border text-primary"
                          />
                          <input 
                            value={opt} 
                            onChange={(e) => updateOption(qIdx, oIdx, e.target.value)} 
                            placeholder={`Option ${String.fromCharCode(65 + oIdx)}`} 
                            className="bg-transparent border-none focus:ring-0 text-xs font-bold w-full p-0"
                          />
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              ))}
              <button onClick={addQuestion} className="w-full py-6 border-2 border-dashed border-border rounded-3xl text-[10px] font-black uppercase tracking-widest text-text-muted hover:border-primary hover:text-primary transition-all">+ Add New Question Node</button>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="p-8 border-t border-border bg-foundation/30 flex items-center justify-between">
          <p className="text-[9px] font-black text-text-muted uppercase tracking-widest italic">Node Status: {formData._id ? 'Synchronized' : 'Draft'}</p>
          <div className="flex items-center gap-4">
            <button onClick={onCancel} className="px-8 py-4 rounded-xl text-[10px] font-black uppercase tracking-widest text-text-muted hover:text-text-primary transition-colors">Discard</button>
            <button onClick={handleSave} disabled={isSaving} className="btn-primary px-12 py-4 text-[10px] font-black uppercase tracking-widest shadow-xl shadow-primary/20">Commit Assessment</button>
          </div>
        </div>
      </div>
    </div>
  );
}
