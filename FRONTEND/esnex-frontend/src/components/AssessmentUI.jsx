import { useState, useEffect, useRef } from "react";
import API from "../api/axios";

const AssessmentUI = ({ assessmentId }) => {
  const [assessment, setAssessment] = useState(null);
  const [attempt, setAttempt] = useState(null);
  const [questions, setQuestions] = useState([]);
  const [currentPart, setCurrentPart] = useState(0);
  const [currentSection, setCurrentSection] = useState(0);
  const [currentQuestion, setCurrentQuestion] = useState(0);
  const [answers, setAnswers] = useState({});
  const [timeLeft, setTimeLeft] = useState(0);
  const [warnings, setWarnings] = useState(0);
  const [submitted, setSubmitted] = useState(false);
  const [results, setResults] = useState(null);
  const [loading, setLoading] = useState(true);
  const timerRef = useRef(null);
  const autoSaveTimerRef = useRef(null);

  function setupAntiCheat(attemptId) {
    if (!assessment?.antiCheat?.enabled) return;

    // Fullscreen mode
    if (assessment.antiCheat.fullscreen) {
      document.documentElement.requestFullscreen?.().catch(err => {
        console.warn("Fullscreen failed", err);
      });
    }

    // Tab switch detection
    if (assessment.antiCheat.tabSwitchDetection) {
      document.addEventListener("visibilitychange", () => {
        if (document.hidden) {
          handleTabSwitch(attemptId);
        }
      });

      window.addEventListener("blur", () => {
        handleTabSwitch(attemptId);
      });
    }

    // Disable copy-paste
    if (assessment.antiCheat.copyPasteDisabled) {
      document.addEventListener("copy", (e) => e.preventDefault());
      document.addEventListener("cut", (e) => e.preventDefault());
      document.addEventListener("paste", (e) => e.preventDefault());
    }

    // Disable inspect element
    if (assessment.antiCheat.inspectDisabled) {
      document.addEventListener("keydown", (e) => {
        if (e.keyCode === 123 || (e.ctrlKey && e.shiftKey && e.keyCode === 73) || (e.ctrlKey && e.shiftKey && e.keyCode === 74)) {
          e.preventDefault();
        }
      });
      document.addEventListener("contextmenu", (e) => e.preventDefault());
    }
  }

  async function handleTabSwitch(attemptId) {
    try {
      const response = await API.post(`/assessments/${attemptId}/tab-switch`);
      setWarnings(response.data.warnings || 0);

      if (response.data.action === "auto-submit") {
        submitAttempt(attemptId);
      }
    } catch (error) {
      console.error("Tab switch recording failed", error);
    }
  }

  function startTimer(attemptId) {
    timerRef.current = setInterval(() => {
      setTimeLeft((prev) => {
        if (prev <= 1) {
          clearInterval(timerRef.current);
          submitAttempt(attemptId);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
  }

  async function submitAttempt(attemptId = attempt._id) {
    try {
      const flattenedAnswers = [];
      questions.forEach((part, partIndex) => {
        part.sections.forEach((section, sectionIndex) => {
          section.questions.forEach((question, questionIndex) => {
            const key = `${partIndex}-${sectionIndex}-${questionIndex}`;
            flattenedAnswers.push({
              questionIndex: getGlobalQuestionIndex(partIndex, sectionIndex, questionIndex),
              questionId: question.questionId || question._id || `${partIndex}-${sectionIndex}-${questionIndex}`,
              studentAnswer: answers[key] || "",
            });
          });
        });
      });

      const response = await API.post(`/assessments/${attemptId}/submit`, {
        answers: flattenedAnswers,
      });
      setSubmitted(true);
      setResults(response.data.result);
      clearInterval(timerRef.current);
    } catch (error) {
      console.error("Submission failed", error);
    }
  }

  const getGlobalQuestionIndex = (partIndex, sectionIndex, questionIndex) => {
    let index = 0;
    for (let part = 0; part < partIndex; part += 1) {
      index += questions[part]?.sections?.reduce((sum, section) => sum + (section.questions?.length || 0), 0) || 0;
    }
    for (let section = 0; section < sectionIndex; section += 1) {
      index += questions[partIndex]?.sections?.[section]?.questions?.length || 0;
    }
    return index + questionIndex;
  };

  async function autoSave(attemptId) {
    const currentPartData = questions[currentPart];
    const currentSectionData = currentPartData?.sections?.[currentSection];
    const sectionQuestions = currentSectionData?.questions || [];

    const sectionHasPassage = Boolean(
      currentSectionData?.passage ||
      currentSectionData?.summary?.passage ||
      sectionQuestions.some((q) => q?.passage || q?.passageText || q?.sourceText || q?.textToSummarize || q?.summary?.passage)
    );

    if (sectionQuestions.length > 1 && sectionHasPassage) {
      await Promise.all(sectionQuestions.map(async (question, questionIndex) => {
        const answerKey = `${currentPart}-${currentSection}-${questionIndex}`;
        await API.post(`/assessments/${attemptId}/answer`, {
          answer: {
            questionId: question.questionId || question._id || `${currentPart}-${currentSection}-${questionIndex}`,
            studentAnswer: answers[answerKey] || "",
            type: question.type || question.questionType || "objective",
            correctAnswer: question.correctAnswer || question.answer || "",
          },
          questionIndex: getGlobalQuestionIndex(currentPart, currentSection, questionIndex),
          partName: currentPartData?.partName || currentPartData?.name || "",
          sectionName: currentSectionData?.name || currentSectionData?.sectionName || "",
          currentQuestionIndex: questionIndex,
        });
      }));
      return;
    }

    const currentQ = sectionQuestions[currentQuestion];
    if (currentQ) {
      const questionIndex = getGlobalQuestionIndex(currentPart, currentSection, currentQuestion);
      await API.post(`/assessments/${attemptId}/answer`, {
        answer: {
          questionId: currentQ.questionId || currentQ._id || `${currentPart}-${currentSection}-${currentQuestion}`,
          studentAnswer: answers[`${currentPart}-${currentSection}-${currentQuestion}`] || "",
          type: currentQ.type || currentQ.questionType || "objective",
          correctAnswer: currentQ.correctAnswer || currentQ.answer || "",
        },
        questionIndex,
        partName: currentPartData?.partName || currentPartData?.name || "",
        sectionName: currentSectionData?.name || currentSectionData?.sectionName || "",
        currentQuestionIndex: currentQuestion,
      });
    }
  }

  async function startAssessment() {
    try {
      const response = await API.post(`/assessments/${assessmentId}/start`);
      // Normalize different backend response shapes
      const resp = response.data || {};
      // Primary shape expected by newer endpoints
      let parts = resp.questionsData?.parts;
      let assessmentData = resp.assessmentData;
      let attempt = resp.attempt;

      // Legacy/alternate shape: attempt contains flat questions array
      if (!parts && attempt?.questions) {
        const grouped = {};
        attempt.questions.forEach((q) => {
          const sectionName = q.sectionName || q.section || "Section";
          if (!grouped[sectionName]) grouped[sectionName] = [];
          const normalizeOptions = (opts) => {
            if (!opts) return [];
            if (Array.isArray(opts)) return opts;
            if (typeof opts === "object") return Object.keys(opts).sort().map(k => opts[k]);
            return [];
          };

          grouped[sectionName].push({
            question: q.questionText || q.question || q.text || "",
            questionId: q.questionId || q.questionId || q.id || "",
            type: q.type || q.questionType || "objective",
            options: normalizeOptions(q.options),
            marks: q.marks || q.marks || 0,
          });
        });

        parts = [
          {
            partName: attempt.selectedPart || "Part A",
            sections: Object.keys(grouped).map((name) => ({ name, questions: grouped[name] })),
          },
        ];

        assessmentData = assessmentData || {
          duration: attempt.duration || 0,
          totalMarks: attempt.totalMarks || 0,
          name: assessment?.name || "Assessment",
        };
      }

      setAssessment(assessmentData || null);
      setAttempt(attempt || null);
      setQuestions(parts || []);
      setTimeLeft((assessmentData?.duration || (attempt?.duration || 0)) * 60);
      setLoading(false);

      // Resolve attempt id (some responses use "id" while others use "_id")
      const attemptIdResolved = attempt?._id || attempt?.id;

      // Anti-cheat setup
      if (attemptIdResolved) setupAntiCheat(attemptIdResolved, attempt?.sessionToken || resp.sessionToken);

      // Start timer
      if (attemptIdResolved) startTimer(attemptIdResolved, (assessmentData?.duration || attempt?.duration || 0) * 60);

      // Auto-save every 30 seconds (managed)
      if (attemptIdResolved) {
        if (autoSaveTimerRef.current) clearInterval(autoSaveTimerRef.current);
        autoSaveTimerRef.current = setInterval(() => autoSave(attemptIdResolved), 30000);
      }
    } catch (error) {
      console.error("Failed to start assessment", error);
      setLoading(false);
    }
  }

  useEffect(() => {
    startAssessment();
    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
      if (autoSaveTimerRef.current) clearInterval(autoSaveTimerRef.current);
    };
  }, [assessmentId]);

  const navigateQuestion = (direction) => {
    const maxQuestions = questions[currentPart]?.sections[currentSection]?.questions.length - 1;
    if (direction === "next" && currentQuestion < maxQuestions) {
      setCurrentQuestion(prev => prev + 1);
    } else if (direction === "prev" && currentQuestion > 0) {
      setCurrentQuestion(prev => prev - 1);
    }
  };

  const navigateSection = (direction) => {
    const maxSections = questions[currentPart]?.sections.length - 1;
    if (direction === "next" && currentSection < maxSections) {
      setCurrentSection(prev => prev + 1);
      setCurrentQuestion(0);
    } else if (direction === "prev" && currentSection > 0) {
      setCurrentSection(prev => prev - 1);
      setCurrentQuestion(0);
    }
  };

  const navigatePart = (direction) => {
    const maxParts = questions.length - 1;
    if (direction === "next" && currentPart < maxParts) {
      setCurrentPart(prev => prev + 1);
      setCurrentSection(0);
      setCurrentQuestion(0);
    } else if (direction === "prev" && currentPart > 0) {
      setCurrentPart(prev => prev - 1);
      setCurrentSection(0);
      setCurrentQuestion(0);
    }
  };

  const formatTime = (seconds) => {
    const hours = Math.floor(seconds / 3600);
    const mins = Math.floor((seconds % 3600) / 60);
    const secs = seconds % 60;
    return `${hours}:${mins.toString().padStart(2, "0")}:${secs.toString().padStart(2, "0")}`;
  };

  if (loading) return (
    <div className="min-h-screen flex items-center justify-center bg-foundation">
      <div className="animate-spin rounded-full h-12 w-12 border-4 border-primary border-t-transparent"></div>
    </div>
  );

  if (submitted && results) {
    return (
      <div className="min-h-screen bg-foundation flex items-center justify-center px-4">
        <div className="max-w-xl w-full card p-12 text-center space-y-10 shadow-2xl shadow-primary/10">
          <div className="space-y-4">
            <div className="w-20 h-20 rounded-full bg-success/10 flex items-center justify-center text-success mx-auto mb-6">
              <svg className="w-10 h-10" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="3" d="M5 13l4 4L19 7" /></svg>
            </div>
            <h1 className="text-4xl font-black tracking-tightest text-text-primary uppercase italic">Submitted</h1>
            <p className="text-text-secondary font-medium uppercase tracking-widest text-[10px]">Assessment Completed Successfully</p>
          </div>
          
          <div className="grid grid-cols-2 gap-4">
            <div className="p-6 bg-foundation rounded-2xl border border-border">
              <div className="text-3xl font-black font-mono text-primary">{results.percentage.toFixed(0)}%</div>
              <div className="text-[10px] font-black text-text-muted uppercase tracking-widest mt-1">Final Score</div>
            </div>
            <div className="p-6 bg-foundation rounded-2xl border border-border">
              <div className={`text-xl font-black uppercase tracking-widest ${results.passed ? 'text-success' : 'text-error'}`}>{results.passed ? "PASSED" : "FAILED"}</div>
              <div className="text-[10px] font-black text-text-muted uppercase tracking-widest mt-2">Status</div>
            </div>
          </div>

          <button
            onClick={() => window.location.href = "/dashboard"}
            className="w-full btn-primary py-4 text-lg font-bold"
          >
            Return to Dashboard
          </button>
        </div>
      </div>
    );
  }

  const currentPartData = questions[currentPart];
  const currentSectionData = currentPartData?.sections[currentSection];
  const sectionQuestions = currentSectionData?.questions || [];
  const currentQ = sectionQuestions[currentQuestion];

  const getAnswerKey = (questionIndex) => `${currentPart}-${currentSection}-${questionIndex}`;
  const getAnswerValue = (questionIndex) => answers[getAnswerKey(questionIndex)] || "";

  const handleAnswerChange = (value, questionIndex = currentQuestion) => {
    const key = getAnswerKey(questionIndex);
    setAnswers((prev) => ({ ...prev, [key]: value }));
  };

  const isQuestionChoice = (question) => {
    return question?.options && [
      "objective",
      "mcq",
      "multiple-choice",
      "multiple choice",
      "multiplechoice",
    ].includes((question?.type || question?.questionType || "").toLowerCase());
  };

  const isCurrentQuestionChoice = isQuestionChoice(currentQ);

  const sectionHasPassage = Boolean(
    currentSectionData?.passage ||
    currentSectionData?.summary?.passage ||
    sectionQuestions.some((q) => q?.passage || q?.passageText || q?.sourceText || q?.textToSummarize || q?.summary?.passage)
  );

  const shouldRenderAllSectionQuestions = sectionQuestions.length > 1 && sectionHasPassage;

  const isSummaryQuestionFor = (question) => {
    const sectionTitle = (currentSectionData?.section_title || currentSectionData?.name || "").toString().toLowerCase();
    const qType = (question?.type || question?.questionType || "").toString().toLowerCase();
    const qText = (question?.question || question?.text || "").toString().toLowerCase();
    const qId = (question?.id || question?.questionId || "").toString().toLowerCase();
    return sectionTitle.includes("summary") || qType === "summary" || qText.includes("summary") || qId.includes("summary");
  };

  const currentAnswerText = getAnswerValue(currentQuestion);
  const wordCount = (txt) => (String(txt).trim() === "" ? 0 : String(txt).trim().split(/\s+/).filter(Boolean).length);
  const isSummaryQuestion = isSummaryQuestionFor(currentQ);

  const passageData = currentSectionData?.passage || currentSectionData?.summary?.passage || currentQ?.passage || currentQ?.passageText || currentQ?.sourceText || currentQ?.textToSummarize || currentQ?.summary?.passage || null;

  return (
    <div className="h-screen flex flex-col bg-foundation selection:bg-primary/20 selection:text-primary overflow-hidden transition-colors duration-500">
      {/* Premium Header */}
      <header className="h-24 bg-surface/80 backdrop-blur-xl border-b border-border flex items-center justify-between px-10 z-50">
        <div className="flex items-center gap-8">
          <div className="text-3xl font-black tracking-tightest text-primary italic">ESNex Learning<span className="text-text-primary">.</span></div>
          <div className="h-10 w-[1px] bg-border"></div>
          <div className="space-y-1">
            <h1 className="text-sm font-black tracking-widest uppercase truncate max-w-[400px]">{assessment?.name || 'Academic Assessment'}</h1>
            <div className="text-[10px] font-black text-text-muted uppercase tracking-widest flex items-center gap-3">
              <span className="px-2 py-0.5 bg-foundation rounded-lg border border-border">{currentPartData?.partName || 'Part A'}</span>
              <span className="text-border">/</span>
              <span className="text-primary">{currentSectionData?.name || 'Section 1'}</span>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-10">
          {warnings > 0 && (
            <div className="flex items-center gap-3 px-4 py-2 bg-error/10 border border-error/20 text-error rounded-xl animate-pulse">
              <span className="w-2 h-2 rounded-full bg-error"></span>
              <span className="text-[10px] font-black uppercase tracking-widest">Integrity Warning: {warnings}</span>
            </div>
          )}
          <div className={`flex items-center gap-4 px-6 py-3 bg-foundation border-2 border-border rounded-2xl font-mono text-2xl font-black shadow-inner ${timeLeft < 300 ? 'text-error animate-pulse border-error/30' : 'text-primary border-primary/20'}`}>
            <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.5" d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" /></svg>
            {formatTime(timeLeft)}
          </div>
          <button
            onClick={() => submitAttempt()}
            className="px-8 py-4 bg-error text-white font-black uppercase tracking-widest text-[10px] rounded-2xl hover:scale-105 active:scale-95 transition-all shadow-xl shadow-error/20 border border-error/50"
          >
            Final Submission
          </button>
        </div>
      </header>

      {/* Modern CBT Layout */}
      <div className="flex-1 flex overflow-hidden">
        {/* Sidebar Question Navigator */}
        <aside className="w-80 bg-surface border-r border-border overflow-y-auto p-10 hidden lg:block custom-scrollbar">
          <div className="space-y-12">
            <div className="space-y-2">
              <h3 className="text-[10px] font-black text-text-muted uppercase tracking-widest">Examination</h3>
              <p className="text-xl font-black tracking-tightest">Navigator</p>
            </div>
            
            <div className="space-y-8">
              {questions.map((part, pIdx) => (
                <div key={pIdx} className="space-y-4">
                  <div className="flex items-center gap-3 px-4 py-2 bg-foundation rounded-xl border border-border">
                    <span className="w-2 h-2 rounded-full bg-primary"></span>
                    <span className="text-[10px] font-black uppercase tracking-widest text-text-primary">{part.partName || `Part ${pIdx + 1}`}</span>
                  </div>
                  
                  <div className="grid grid-cols-4 gap-3">
                    {part.sections.flatMap((s, sIdx) => s.questions.map((q, qIdx) => {
                      const isActive = currentPart === pIdx && currentSection === sIdx && currentQuestion === qIdx;
                      const isAnswered = !!answers[`${pIdx}-${sIdx}-${qIdx}`];
                      return (
                        <button
                          key={`${sIdx}-${qIdx}`}
                          onClick={() => { setCurrentPart(pIdx); setCurrentSection(sIdx); setCurrentQuestion(qIdx); }}
                          className={`aspect-square rounded-xl text-[10px] font-black transition-all border-2 flex items-center justify-center ${isActive ? 'border-primary bg-primary text-white scale-110 shadow-lg shadow-primary/20 z-10' : isAnswered ? 'border-primary/20 bg-primary/5 text-primary' : 'border-border bg-foundation text-text-muted hover:border-text-muted'}`}
                        >
                          {(qIdx + 1).toString().padStart(2, '0')}
                        </button>
                      );
                    }))}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </aside>

        {/* Question Area */}
        <main className="flex-1 overflow-y-auto bg-foundation/30 p-12 md:p-20 custom-scrollbar">
          <div className="max-w-4xl mx-auto space-y-16 pb-32">
            {sectionQuestions.length > 0 && (
              <>
                {/* Passage Column (Optional) */}
                {passageData && (
                  <div className="card p-12 bg-surface border-primary/20 prose prose-indigo dark:prose-invert max-w-none shadow-2xl shadow-primary/5 relative overflow-hidden group">
                    <div className="absolute top-0 left-0 w-2 h-full bg-primary opacity-20 group-hover:opacity-100 transition-opacity"></div>
                    <div className="space-y-6">
                      <div className="flex items-center gap-3 text-[10px] font-black uppercase tracking-widest text-primary mb-8">
                        <span className="w-8 h-[2px] bg-primary"></span>
                        Reference Material
                      </div>
                      {Array.isArray(passageData)
                        ? passageData.map((para, idx) => (
                            <p key={idx} className="text-xl text-text-primary font-medium leading-relaxed indent-8">{para.text || para}</p>
                          ))
                        : <p className="text-xl text-text-primary font-medium leading-relaxed indent-8">{passageData}</p>
                      }
                    </div>
                    {(currentSectionData?.summary?.instruction || currentQ?.summary?.instruction) && (
                      <div className="mt-12 p-6 bg-primary/5 border border-primary/20 rounded-2xl text-sm font-bold text-primary italic flex gap-4 items-center">
                        <span className="text-2xl">💡</span>
                        {currentSectionData?.summary?.instruction || currentQ?.summary?.instruction}
                      </div>
                    )}
                  </div>
                )}

                {/* Question Details */}
                <div className="space-y-16">
                  {shouldRenderAllSectionQuestions ? (
                    <div className="space-y-20">
                      {sectionQuestions.map((question, qIndex) => (
                        <div key={qIndex} className="space-y-10 animate-in fade-in slide-in-from-bottom-8 duration-700" style={{ animationDelay: `${qIndex * 100}ms` }}>
                          <div className="flex items-start gap-8">
                            <span className="w-14 h-14 rounded-2xl bg-primary/10 text-primary border border-primary/20 flex items-center justify-center font-black text-2xl shrink-0 shadow-lg shadow-primary/5">
                              {qIndex + 1}
                            </span>
                            <h3 className="text-3xl font-black tracking-tight text-text-primary leading-tight pt-2">
                              {question.question || question.text}
                            </h3>
                          </div>
                          
                          <div className="pl-22">
                            {renderQuestionInput(question, qIndex)}
                          </div>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <div className="space-y-12 animate-in fade-in slide-in-from-bottom-12 duration-700">
                      <div className="flex items-start gap-10">
                        <span className="w-20 h-20 rounded-3xl bg-primary/10 text-primary border border-primary/20 flex items-center justify-center font-black text-4xl shrink-0 shadow-xl shadow-primary/5">
                          {(currentQuestion + 1).toString().padStart(2, '0')}
                        </span>
                        <div className="space-y-4 pt-2">
                          <span className="text-[10px] font-black uppercase tracking-widest text-primary">Question {currentQuestion + 1}</span>
                          <h3 className="text-4xl font-black tracking-tightest text-text-primary leading-tight">
                            {currentQ.question || currentQ.text}
                          </h3>
                        </div>
                      </div>
                      
                      <div className="pl-30 max-w-3xl">
                        {renderQuestionInput(currentQ, currentQuestion)}
                      </div>
                    </div>
                  )}
                </div>
              </>
            )}
          </div>
        </main>
      </div>

      {/* Sticky Bottom Controls */}
      <footer className="h-24 bg-surface/80 backdrop-blur-xl border-t border-border flex items-center justify-between px-10 shadow-2xl">
        <div className="flex items-center gap-6">
          {!shouldRenderAllSectionQuestions && (
            <>
              <button
                onClick={() => navigateQuestion("prev")}
                disabled={currentQuestion === 0}
                className="px-8 py-4 font-black uppercase tracking-widest text-[10px] text-text-secondary hover:text-primary disabled:opacity-30 transition-all flex items-center gap-3 bg-foundation border border-border rounded-2xl"
              >
                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.5" d="M15 19l-7-7 7-7" /></svg>
                Back
              </button>
              <button
                onClick={() => navigateQuestion("next")}
                disabled={currentQuestion === (currentSectionData?.questions.length - 1)}
                className="px-12 py-4 bg-primary text-white font-black uppercase tracking-widest text-[10px] rounded-2xl hover:scale-105 active:scale-95 transition-all shadow-xl shadow-primary/20 disabled:opacity-30 flex items-center gap-3"
              >
                Next Item
                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.5" d="M9 5l7 7-7 7" /></svg>
              </button>
            </>
          )}
          
          <div className="h-8 w-[1px] bg-border mx-4"></div>
          
          <div className="flex gap-3">
            {currentSection > 0 && (
              <button
                onClick={() => navigateSection("prev")}
                className="px-6 py-3 bg-foundation border border-border rounded-xl font-black uppercase tracking-widest text-[8px] text-text-secondary hover:bg-border transition-all"
              >
                Prev Section
              </button>
            )}
            {currentSection < (currentPartData?.sections.length - 1) && (
              <button
                onClick={() => navigateSection("next")}
                className="px-6 py-3 bg-primary/10 border border-primary/20 rounded-xl font-black uppercase tracking-widest text-[8px] text-primary hover:bg-primary/20 transition-all"
              >
                Next Section
              </button>
            )}
          </div>
        </div>
        
        <div className="flex items-center gap-8">
          <div className="flex flex-col items-end">
            <span className="text-[10px] font-black text-text-muted uppercase tracking-widest mb-1">Completion</span>
            <div className="flex items-center gap-4">
              <div className="w-48 h-2 bg-foundation rounded-full overflow-hidden border border-border shadow-inner">
                <div 
                  className="h-full bg-primary transition-all duration-1000 shadow-lg shadow-primary/20" 
                  style={{ width: `${Math.round((Object.keys(answers).length / questions.reduce((sum, p) => sum + p.sections.reduce((sSum, s) => sSum + s.questions.length, 0), 0)) * 100)}%` }}
                ></div>
              </div>
              <span className="text-sm font-black font-mono text-primary">
                {Math.round((Object.keys(answers).length / questions.reduce((sum, p) => sum + p.sections.reduce((sSum, s) => sSum + s.questions.length, 0), 0)) * 100)}%
              </span>
            </div>
          </div>
        </div>
      </footer>
    </div>
  );

  function renderQuestionInput(question, qIndex) {
    const isChoice = isQuestionChoice(question);
    const answerKey = getAnswerKey(qIndex);
    const answerValue = answers[answerKey] || "";
    const isSummary = isSummaryQuestionFor(question);

    if (question.options && isChoice) {
      return (
        <div className="grid gap-4 ml-16 md:ml-22 max-w-2xl">
          {question.options.map((option, idx) => {
            const isSelected = answers[answerKey] === option;
            return (
              <label key={idx} className={`group flex items-center gap-6 p-6 rounded-2xl border-2 transition-all cursor-pointer relative overflow-hidden ${isSelected ? 'border-primary bg-primary/5 ring-4 ring-primary/10' : 'border-border bg-surface hover:border-text-muted'}`}>
                <span className={`w-10 h-10 rounded-xl flex items-center justify-center font-black text-sm transition-all ${isSelected ? 'bg-primary text-white' : 'bg-foundation text-text-secondary group-hover:bg-text-muted group-hover:text-white'}`}>
                  {String.fromCharCode(65 + idx)}
                </span>
                <input
                  type="radio"
                  name={`answer-${currentPart}-${currentSection}-${qIndex}`}
                  value={option}
                  checked={isSelected}
                  onChange={(e) => handleAnswerChange(e.target.value, qIndex)}
                  className="sr-only"
                />
                <span className={`text-lg font-bold ${isSelected ? 'text-text-primary' : 'text-text-secondary'}`}>{option}</span>
                {isSelected && (
                  <div className="absolute top-0 right-0 p-3">
                    <svg className="w-5 h-5 text-primary" fill="currentColor" viewBox="0 0 20 20"><path fillRule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zm3.707-9.293a1 1 0 00-1.414-1.414L9 10.586 7.707 9.293a1 1 0 00-1.414 1.414l2 2a1 1 0 001.414 0l4-4z" clipRule="evenodd" /></svg>
                  </div>
                )}
              </label>
            );
          })}
        </div>
      );
    }

    return (
      <div className="ml-16 md:ml-22 space-y-4">
        <textarea
          value={answerValue}
          onChange={(e) => handleAnswerChange(e.target.value, qIndex)}
          placeholder={isSummary ? "Write your summary here..." : "Type your professional answer here..."}
          className={`w-full p-8 bg-surface border-2 rounded-2xl outline-none transition-all font-medium leading-relaxed resize-none ${isSummary ? 'border-secondary/20 focus:border-secondary focus:ring-4 focus:ring-secondary/10' : 'border-border focus:border-primary focus:ring-4 focus:ring-primary/10'}`}
          rows={isSummary ? 6 : 12}
        />
        {isSummary && (
          <div className="flex items-center justify-between text-[10px] font-black uppercase tracking-widest text-text-muted">
            <div className="flex gap-4">
              {question?.minWords && <span>Min: {question.minWords}</span>}
              {question?.maxWords && <span>Max: {question.maxWords}</span>}
            </div>
            <div className={`px-3 py-1 rounded-full ${wordCount(answerValue) > (question?.maxWords || 500) ? 'bg-error/10 text-error' : 'bg-foundation text-text-secondary'}`}>
              {wordCount(answerValue)} Words
            </div>
          </div>
        )}
      </div>
    );
  }
};

export default AssessmentUI;
