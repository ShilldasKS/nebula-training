
import React, { useState, useEffect } from 'react';
import ReactMarkdown from 'react-markdown';
// Force Rebuild
import { OnboardingPhase, UserRole, OnboardingState, QuizQuestion } from './types';
import { PASS_SCORE_PERCENTAGE } from './constants';
import * as api from './services/apiService';
import Layout from './components/Layout';
import {
  CheckCircle, Brain, BookOpen, Trophy, ChevronRight,
  Mail, Users, Code, RefreshCw, AlertCircle, Sparkles,
  Info, History, Lock, Eye, EyeOff, LogOut, CloudUpload,
  Shield, FileText, MessageSquare, Layout as LayoutDashboard, Signal, AlertTriangle
} from 'lucide-react';

const App: React.FC = () => {
  const [state, setState] = useState<OnboardingState>({
    email: '',
    role: UserRole.UNASSIGNED,
    currentPhase: OnboardingPhase.HOME,
    topics: [],
    topicIndex: 0,
    score: 0,
    quizQuestions: [],
    currentQuizIndex: 0,
    isReturningUser: false,
  });

  const [loading, setLoading] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [content, setContent] = useState<string>('');
  const [error, setError] = useState<string | null>(null);
  const [usingFallback, setUsingFallback] = useState(false);

  const handleLogin = async (emailInput: string, password?: string) => {
    // Normalize email to prevent case-sensitivity issues
    const email = emailInput.toLowerCase().trim();

    setLoading(true);
    setError(null);
    try {
      const result = await api.loginEmployee(email, password);
      console.log("Login Result:", result);

      // Permission check based on n8n response [ { "Permission": "allow", ... } ]
      if (result.Permission === 'allow') {
        // Robust Role Check: Handle case sensitivity and variations
        let userRole = UserRole.UNASSIGNED;

        if (result.role) {
          const normalizedRole = String(result.role).toLowerCase().trim();
          if (normalizedRole === 'developer') userRole = UserRole.DEVELOPER;
          else if (normalizedRole === 'sales/hr' || normalizedRole === 'sales' || normalizedRole === 'hr') userRole = UserRole.SALES_HR;
          else if (normalizedRole === 'unassigned') userRole = UserRole.UNASSIGNED;
          // If it matches exact enum value (e.g. "Developer"), use it
          else if (Object.values(UserRole).includes(result.role as UserRole)) userRole = result.role as UserRole;
        }

        if (userRole === UserRole.UNASSIGNED) {
          setState(prev => ({
            ...prev,
            email,
            role: UserRole.UNASSIGNED,
            currentPhase: OnboardingPhase.ROLE_SELECTION
          }));
          return;
        }

        const { message, topics } = await api.getWelcomeMessage(userRole, email);

        setContent(message);
        setState(prev => ({
          ...prev,
          email,
          role: userRole,
          // Use topics from welcome webhook if available, else from login result, else empty
          topics: (topics && topics.length > 0) ? topics : ((result.topics && result.topics.length > 0) ? result.topics : []),
          // Map current_step or current_learning_step from Supabase response to topicIndex
          // Backend is 1-based, Frontend is 0-based. Shift by -1.
          topicIndex: Math.max(0, (result.current_learning_step || result.current_step || result.current_topic_index || 1) - 1),
          isReturningUser: true,
          currentPhase: OnboardingPhase.WELCOME
        }));
      } else if (result.Permission === 'retry') {
        setError("Login failed. Please verify your password and try again.");
      } else {
        setError(result.message || "Unauthorized. Please contact your system administrator.");
      }
    } catch (err) {
      console.error("Login process error:", err);
      setError("Authentication service is temporarily unavailable. Check n8n webhook connection.");
    } finally {
      setLoading(false);
    }
  };

  const selectRole = async (role: UserRole) => {
    setLoading(true);
    setError(null);
    setUsingFallback(false);
    try {
      // 1. Explicitly save the role to the database first
      await api.saveUserRole(state.email, role);
      console.log(`[App] Role ${role} saved for ${state.email}`);

      // 2. Then proceed to fetch content
      let fetchedTopics = await api.getOnboardingTopics(role, state.email);
      if (!fetchedTopics || fetchedTopics.length === 0) {
        fetchedTopics = [];
        setUsingFallback(true);
      }
      const { message, topics: welcomeTopics } = await api.getWelcomeMessage(role, state.email);

      if ((!fetchedTopics || fetchedTopics.length === 0) && welcomeTopics && welcomeTopics.length > 0) {
        fetchedTopics = welcomeTopics;
      }

      // If we still have no topics, fallback but don't error out completely
      if (!fetchedTopics || fetchedTopics.length === 0) {
        setUsingFallback(true);
      } else {
        setUsingFallback(false);
      }

      setContent(message);
      setState(prev => ({
        ...prev,
        role,
        topics: fetchedTopics,
        currentPhase: OnboardingPhase.WELCOME
      }));

      try {
        await api.updateProgress(state.email, 0, role);
      } catch (progressErr) {
        console.warn("Failed to update progress, continuing anyway:", progressErr);
      }
    } catch (err) {
      console.error("Role selection error:", err);
      // Only show error if we critically failed to get content
      // If we have content but updateProgress failed, we shouldn't be here (handled above)
      setError("Unable to load onboarding content. Please try again.");
      setState(prev => ({ ...prev, role, topics: [], currentPhase: OnboardingPhase.WELCOME }));
      setUsingFallback(true);
    } finally {
      setLoading(false);
    }
  };

  const startLearning = async () => {
    if (state.topics.length === 0) return;
    setLoading(true);
    try {
      const currentTopic = state.topics[state.topicIndex];
      console.log(`[App] Starting Learning. Index: ${state.topicIndex}, Topic: "${currentTopic}"`);

      const topicContent = await api.getTopicContent(currentTopic, state.role, state.email, state.topicIndex);
      console.log(`[App] Received Content for "${currentTopic}":`, topicContent.substring(0, 50) + "...");

      setContent(topicContent);
      setState(prev => ({ ...prev, currentPhase: OnboardingPhase.LEARNING }));
    } catch (err) {
      console.error("[App] startLearning Error:", err);
      setError("Failed to load learning module.");
    } finally {
      setLoading(false);
    }
  };

  const nextTopic = async () => {
    const nextIdx = state.topicIndex + 1;
    console.log(`[App] Requesting Next Topic. Current Index: ${state.topicIndex}, Next Index: ${nextIdx}`);

    if (nextIdx < state.topics.length) {
      setLoading(true);
      setSyncing(true);

      const nextTopicName = state.topics[nextIdx];
      console.log(`[App] Next Topic Name: "${nextTopicName}"`);

      try {
        // Fetch content first - this is critical for the UI
        const topicContent = await api.getTopicContent(nextTopicName, state.role, state.email, nextIdx);
        console.log(`[App] Received Content for "${nextTopicName}":`, topicContent.substring(0, 50) + "...");

        // Update progress in background - failure here shouldn't block navigation
        api.updateProgress(state.email, nextIdx, state.role)
          .catch(err => console.warn("Background progress sync failed:", err));

        setContent(topicContent);
        setState(prev => ({ ...prev, topicIndex: nextIdx }));
      } catch (err) {
        console.error("Failed to load next topic content:", err);
        setError("Failed to load the next module. Please try again.");
      } finally {
        setLoading(false);
        setSyncing(false);
      }
    } else {
      console.log("[App] Final module reached. Learning Completed.");
      setState(prev => ({ ...prev, currentPhase: OnboardingPhase.LEARNING_COMPLETED }));
    }
  };

  const startQuiz = async () => {
    setLoading(true);
    try {
      const questions = await api.getQuizQuestions(state.role, state.topics, state.email);
      setState(prev => ({
        ...prev,
        currentPhase: OnboardingPhase.QUIZ,
        quizQuestions: questions,
        currentQuizIndex: 0,
        score: 0,
        currentScorePercentage: (questions.length > 0) ? (questions[0].currentScore || undefined) : undefined
      }));
    } catch (err) {
      setError("Quiz generation failed. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  const handleLogout = () => {
    setState({
      email: '',
      role: UserRole.UNASSIGNED,
      currentPhase: OnboardingPhase.LOGIN,
      topics: [],
      topicIndex: 0,
      score: 0,
      quizQuestions: [],
      currentQuizIndex: 0,
      isReturningUser: false,
    });
    setError(null);
    setContent('');
  };

  const handleAnswer = async (answer: string) => {
    const currentQ = state.quizQuestions[state.currentQuizIndex];
    // Optimistic update for local score (optional, but kept for consistency)
    const isCorrect = answer === currentQ.correct;

    setLoading(true); // Show loading while fetching next question
    try {
      const nextQ = await api.getNextQuestion(state.role, state.email, currentQ.q, answer);

      if (nextQ && 'q' in nextQ) {
        // It's a new question
        setState(prev => ({
          ...prev,
          quizQuestions: [...prev.quizQuestions, nextQ as QuizQuestion],
          currentQuizIndex: prev.currentQuizIndex + 1,
          score: isCorrect ? prev.score + 1 : prev.score, // Keep local score for UI, though backend decides final
          selectedAnswer: undefined, // Reset selection
          currentScorePercentage: nextQ.currentScore // Update live score from backend
        }));
      } else if (nextQ && 'passed' in nextQ) {
        // It's a result object
        setState(prev => ({
          ...prev,
          currentPhase: OnboardingPhase.RESULT,
          score: (nextQ as any).score || (isCorrect ? prev.score + 1 : prev.score),
          finalPercentage: (nextQ as any).score, // Assuming backend returns score as percentage (0-100)
          congratsMessage: (nextQ as any).message
        }));
        // If backend says we passed, ensure we show passed.
        // Current ResultView calculates: Math.round((state.score / (state.quizQuestions.length || 1)) * 100) >= 70
        // If backend returns score=80, it should be fine.
      } else {
        // Null or unknown -> End quiz (fallback)
        setState(prev => ({
          ...prev,
          currentQuizIndex: prev.currentQuizIndex + 1,
          score: isCorrect ? prev.score + 1 : prev.score,
          selectedAnswer: undefined
        }));
      }
    } catch (err) {
      console.error("Failed to fetch next question:", err);
      // Fallback to local progression
      setState(prev => ({
        ...prev,
        score: isCorrect ? prev.score + 1 : prev.score,
        currentQuizIndex: prev.currentQuizIndex + 1,
        selectedAnswer: undefined
      }));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (state.currentPhase === OnboardingPhase.QUIZ && state.currentQuizIndex === state.quizQuestions.length && state.quizQuestions.length > 0) {
      setState(prev => ({ ...prev, currentPhase: OnboardingPhase.RESULT }));
    }
  }, [state.currentQuizIndex, state.quizQuestions.length, state.currentPhase]);

  const HomeView = () => {
    const [activeTab, setActiveTab] = useState<'overview' | 'handbook' | 'policy' | 'protocols'>('overview');

    const SidebarItem = ({ id, icon: Icon, label }: { id: typeof activeTab, icon: any, label: string }) => (
      <div
        onClick={() => setActiveTab(id)}
        className={`flex items-center p-3 rounded-xl cursor-pointer transition-colors ${activeTab === id ? 'bg-indigo-50 text-indigo-600' : 'text-slate-400 hover:bg-slate-50'}`}
      >
        <div className="w-5 h-5"><Icon size={20} /></div>
        <span className="ml-3 font-medium hidden lg:block">{label}</span>
      </div>
    );

    return (
      <div className="flex bg-slate-50 min-h-screen text-slate-800 font-sans">
        {/* Sidebar Mockup */}
        <div className="w-20 lg:w-64 bg-white border-r border-slate-100 flex-col hidden md:flex">
          <div className="h-20 flex items-center justify-center border-b border-slate-50">
            <div className="w-8 h-8 bg-indigo-600 rounded-lg flex items-center justify-center text-white font-bold">N</div>
            <span className="ml-3 font-bold text-xl hidden lg:block">Nebula</span>
          </div>
          <div className="p-4 space-y-2">
            <div className="flex items-center p-3 bg-indigo-50 text-indigo-600 rounded-xl cursor-pointer">
              <div className="w-5 h-5"><LayoutDashboard size={20} /></div>
              <span className="ml-3 font-medium hidden lg:block">Overview</span>
            </div>
            <div className="flex items-center p-3 text-slate-400 hover:bg-slate-50 rounded-xl cursor-pointer">
              <div className="w-5 h-5"><BookOpen size={20} /></div>
              <span className="ml-3 font-medium hidden lg:block">Handbook</span>
            </div>
            <div className="flex items-center p-3 text-slate-400 hover:bg-slate-50 rounded-xl cursor-pointer">
              <div className="w-5 h-5"><Shield size={20} /></div>
              <span className="ml-3 font-medium hidden lg:block">IT Policy</span>
            </div>
            <div className="flex items-center p-3 text-red-400 hover:bg-red-50 hover:text-red-600 rounded-xl cursor-pointer">
              <div className="w-5 h-5"><AlertTriangle size={20} /></div>
              <span className="ml-3 font-medium hidden lg:block">Protocols</span>
            </div>
          </div>
        </div>

        {/* Main Content */}
        <div className="flex-1 p-8 lg:p-12 overflow-y-auto">
          {/* Header */}
          <div className="flex justify-between items-center mb-10">
            <div>
              <h1 className="text-3xl font-bold text-slate-900">
                {activeTab === 'overview' ? 'Welcome to Nebula Innovations' :
                  activeTab === 'handbook' ? 'Employee Handbook' :
                    activeTab === 'policy' ? 'IT Policy' : 'Crisis Protocols'}
              </h1>
              <p className="text-slate-500 mt-1">
                {activeTab === 'overview' ? 'Building the future, one star at a time.' :
                  activeTab === 'handbook' ? 'Your guide to life at Nebula.' :
                    activeTab === 'policy' ? 'Security protocols and guidelines.' : 'Social media crisis management.'}
              </p>
            </div>
            <div className="flex items-center space-x-4">
              <div className="w-10 h-10 rounded-full bg-slate-200 overflow-hidden">
                <img src="https://api.dicebear.com/7.x/avataaars/svg?seed=Nebula" alt="Avatar" />
              </div>
            </div>
          </div>

          {activeTab === 'overview' && (
            <>
              {/* Cards Section */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 mb-10">
                {/* Card 1 */}
                <div onClick={() => setActiveTab('handbook')} className="bg-blue-600 text-white p-8 rounded-[2rem] relative overflow-hidden shadow-lg hover:shadow-xl transition-shadow cursor-pointer group">
                  <div className="absolute top-0 right-0 p-6 opacity-20 group-hover:opacity-30 transition-opacity">
                    <Users size={120} />
                  </div>
                  <div className="relative z-10">
                    <div className="flex -space-x-2 mb-4">
                      <div className="w-8 h-8 rounded-full bg-blue-400 border-2 border-blue-500"></div>
                      <div className="w-8 h-8 rounded-full bg-blue-300 border-2 border-blue-500"></div>
                      <div className="w-8 h-8 rounded-full bg-blue-200 border-2 border-blue-500 flex items-center justify-center text-xs font-bold text-blue-800">+12</div>
                    </div>
                    <h3 className="text-2xl font-bold mb-1">Company Culture</h3>
                    <p className="text-blue-100 mb-8">Hybrid Work, Benefits & "The Chill Policy"</p>

                    <div className="flex items-end justify-between">
                      <div className="text-sm font-medium opacity-80">Employee Handbook 2026</div>
                      <div className="w-1/2 bg-blue-400/50 h-1.5 rounded-full overflow-hidden">
                        <div className="w-3/4 bg-white h-full"></div>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Card 2 */}
                <div onClick={() => setActiveTab('policy')} className="bg-indigo-600 text-white p-8 rounded-[2rem] relative overflow-hidden shadow-lg hover:shadow-xl transition-shadow cursor-pointer group">
                  <div className="absolute top-0 right-0 p-6 opacity-20 group-hover:opacity-30 transition-opacity">
                    <Shield size={120} />
                  </div>
                  <div className="relative z-10">
                    <div className="flex -space-x-2 mb-4">
                      <div className="w-8 h-8 rounded-full bg-indigo-400 border-2 border-indigo-500"></div>
                      <div className="w-8 h-8 rounded-full bg-indigo-300 border-2 border-indigo-500"></div>
                    </div>
                    <h3 className="text-2xl font-bold mb-1">IT & Security</h3>
                    <p className="text-indigo-100 mb-8">Wi-Fi, Hardware & Software Access</p>

                    <div className="flex items-end justify-between">
                      <div className="text-sm font-medium opacity-80">Policy v2.0 Active</div>
                      <div className="w-1/2 bg-indigo-400/50 h-1.5 rounded-full overflow-hidden">
                        <div className="w-full bg-white h-full"></div>
                      </div>
                    </div>
                  </div>
                </div>
                {/* Card 3 - Protocols Link */}
                <div onClick={() => setActiveTab('protocols')} className="bg-red-500 text-white p-8 rounded-[2rem] relative overflow-hidden shadow-lg hover:shadow-xl transition-shadow cursor-pointer group lg:col-span-2">
                  <div className="absolute top-0 right-0 p-6 opacity-20 group-hover:opacity-30 transition-opacity">
                    <AlertTriangle size={120} />
                  </div>
                  <div className="relative z-10 flex items-center justify-between">
                    <div>
                      <h3 className="text-2xl font-bold mb-1">Crisis Protocols</h3>
                      <p className="text-red-100">Social Media & PR Emergency Response</p>
                    </div>
                    <div className="bg-white/20 p-3 rounded-xl backdrop-blur-sm">
                      <AlertTriangle size={32} />
                    </div>
                  </div>
                </div>
              </div>

              {/* Activity / Stats Mockup */}
              <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
                <div className="lg:col-span-2 bg-white p-6 rounded-3xl border border-slate-100">
                  <h3 className="font-bold text-slate-800 mb-4">Latest Updates</h3>
                  <div className="space-y-6">
                    <div className="flex items-start space-x-4">
                      <div className="w-10 h-10 rounded-full bg-purple-100 flex items-center justify-center text-purple-600"><Sparkles size={20} /></div>
                      <div>
                        <h4 className="font-bold text-slate-700 text-sm">Brand Voice: "The Witty Expert"</h4>
                        <p className="text-xs text-slate-400 mt-1">New guidelines for Social Media posted.</p>
                      </div>
                    </div>
                    <div className="flex items-start space-x-4">
                      <div className="w-10 h-10 rounded-full bg-emerald-100 flex items-center justify-center text-emerald-600"><Shield size={20} /></div>
                      <div>
                        <h4 className="font-bold text-slate-700 text-sm">IT Security Setup</h4>
                        <p className="text-xs text-slate-400 mt-1">Review the new Wi-Fi protocols.</p>
                      </div>
                    </div>
                  </div>
                </div>

                <div className="bg-white p-6 rounded-3xl border border-slate-100 flex flex-col justify-center items-center text-center space-y-4">
                  <div className="w-16 h-16 bg-emerald-50 rounded-full flex items-center justify-center text-emerald-500 mb-2">
                    <Trophy size={32} />
                  </div>
                  <h3 className="font-bold text-slate-800">Ready to join us?</h3>
                  <p className="text-sm text-slate-500">Begin your official onboarding process.</p>
                  <button
                    onClick={() => setState(prev => ({ ...prev, currentPhase: OnboardingPhase.LOGIN }))}
                    className="w-full bg-slate-900 text-white py-3 rounded-xl font-bold hover:bg-black transition-all shadow-lg flex items-center justify-center space-x-2"
                  >
                    <span>Start Learning</span>
                    <ChevronRight size={16} />
                  </button>
                </div>
              </div>

            </>
          )} {activeTab === 'handbook' && (
            <div className="bg-white p-8 rounded-[2rem] border border-slate-100 whitespace-pre-line animate-in fade-in zoom-in-95 duration-300">
              <h2 className="text-xl font-bold text-indigo-700 mb-4">NEBULA INNOVATIONS - EMPLOYEE HANDBOOK 2026</h2>
              <div className="space-y-6">
                <div className="p-4 bg-slate-50 rounded-2xl border border-slate-100">
                  <h3 className="font-bold text-slate-800 mb-2">1. WORKING HOURS</h3>
                  <ul className="list-disc list-inside text-slate-600 space-y-1 ml-2">
                    <li>Standard hours: 10:00 AM to 7:00 PM IST, Mon-Fri.</li>
                    <li><span className="font-semibold text-indigo-600">Hybrid Model:</span> Tue-Thu in Office (HSR Layout). Mon & Fri Remote.</li>
                    <li>Flexible Timing: Start between 8:30 AM - 11:00 AM (9 hours mandatory).</li>
                  </ul>
                </div>
                <div className="p-4 bg-slate-50 rounded-2xl border border-slate-100">
                  <h3 className="font-bold text-slate-800 mb-2">2. LEAVE POLICY (The "Chill" Policy)</h3>
                  <ul className="list-disc list-inside text-slate-600 space-y-1 ml-2">
                    <li>Casual Leave (CL): 12 days/year. No approval for {'<'}2 days.</li>
                    <li>Sick Leave (SL): 12 days/year. Medical cert if {'>'}3 days.</li>
                    <li>Privilege Leave (PL): 18 days/year. Encashable.</li>
                    <li>Parental: Paternity (2 weeks), Maternity (26 weeks).</li>
                    <li>Holidays: Standard Karnataka Govt list.</li>
                  </ul>
                </div>
                <div className="p-4 bg-slate-50 rounded-2xl border border-slate-100">
                  <h3 className="font-bold text-slate-800 mb-2">3. SALARY & BENEFITS</h3>
                  <ul className="list-disc list-inside text-slate-600 space-y-1 ml-2">
                    <li>Credited on last working day of the month.</li>
                    <li>PF: 12% contribution.</li>
                    <li>Insurance: ₹5 Lakhs coverage (Family) via Acko.</li>
                  </ul>
                </div>
                <div className="p-4 bg-slate-50 rounded-2xl border border-slate-100">
                  <h3 className="font-bold text-slate-800 mb-2">4. DRESS CODE</h3>
                  <p className="text-slate-600 ml-2">Smart Casuals. Shorts allowed on Remote Days (Fri).</p>
                </div>
              </div>
            </div>
          )} {activeTab === 'policy' && (
            <div className="bg-white p-8 rounded-[2rem] border border-slate-100 whitespace-pre-line animate-in fade-in zoom-in-95 duration-300">
              <h2 className="text-xl font-bold text-indigo-700 mb-4">NEBULA INNOVATIONS - IT & SECURITY SETUP</h2>
              <div className="space-y-6">
                <div className="p-4 bg-slate-50 rounded-2xl border border-slate-100">
                  <div className="flex items-start justify-between">
                    <div>
                      <h3 className="font-bold text-slate-800 mb-2">1. WI-FI ACCESS</h3>
                      <p className="text-slate-600"><span className="font-semibold">Network:</span> Nebula_HSR_5G</p>
                      <p className="text-slate-600"><span className="font-semibold">Password:</span> "LaunchToTheStars2026!"</p>
                    </div>
                    <div className="bg-indigo-100 text-indigo-600 p-2 rounded-lg"><Signal size={24} /></div>
                  </div>
                  <p className="text-xs text-slate-400 mt-2">*Use 'Nebula_Guest' for visitors.</p>
                </div>
                <div className="p-4 bg-slate-50 rounded-2xl border border-slate-100">
                  <h3 className="font-bold text-slate-800 mb-2">2. HARDWARE</h3>
                  <ul className="list-disc list-inside text-slate-600 space-y-1 ml-2">
                    <li><span className="font-semibold">Developers:</span> MacBook Pro M2 (16GB/512GB).</li>
                    <li><span className="font-semibold">Sales/HR:</span> Dell XPS 13.</li>
                    <li className="text-orange-600 text-sm mt-1">Report lost devices to it-support@nebula.in within 2 hours.</li>
                  </ul>
                </div>
                <div className="p-4 bg-slate-50 rounded-2xl border border-slate-100">
                  <h3 className="font-bold text-slate-800 mb-2">3. SOFTWARE REQUESTS</h3>
                  <div className="grid grid-cols-3 gap-4 mt-2">
                    <div className="bg-white p-3 rounded-xl border border-slate-200 text-center">
                      <div className="font-bold text-slate-700">Slack</div>
                      <div className="text-xs text-slate-400">Comms</div>
                    </div>
                    <div className="bg-white p-3 rounded-xl border border-slate-200 text-center">
                      <div className="font-bold text-slate-700">Jira</div>
                      <div className="text-xs text-slate-400">Tasks</div>
                    </div>
                    <div className="bg-white p-3 rounded-xl border border-slate-200 text-center">
                      <div className="font-bold text-slate-700">Notion</div>
                      <div className="text-xs text-slate-400">Docs</div>
                    </div>
                  </div>
                  <p className="text-xs text-red-400 mt-3 font-medium">No unauthorized software (torrents/games).</p>
                </div>
              </div>
            </div>
          )} {activeTab === 'protocols' && (
            <div className="bg-white p-8 rounded-[2rem] border border-slate-100 whitespace-pre-line animate-in fade-in zoom-in-95 duration-300">
              <h2 className="text-xl font-bold text-red-600 mb-4">NEBULA INNOVATIONS - SOCIAL MEDIA CRISIS PROTOCOLS</h2>

              <div className="space-y-6">
                <div className="p-4 bg-red-50 rounded-2xl border border-red-100">
                  <h3 className="font-bold text-red-800 mb-2">1. DEFINITION OF A CRISIS</h3>
                  <p className="text-slate-700">Negative sentiment {'>'} 50 comments/hour OR major PR error.</p>
                </div>

                <div className="p-4 bg-slate-50 rounded-2xl border border-slate-100">
                  <h3 className="font-bold text-slate-800 mb-2">2. THE "D.D.R." PROTOCOL</h3>
                  <ul className="list-disc list-inside text-slate-600 space-y-2 ml-2">
                    <li><span className="font-bold text-indigo-600">DETECT:</span> Monitor Sprout Social. Flag if sentiment {'<'} 40%.</li>
                    <li><span className="font-bold text-indigo-600">DRAFT:</span> Do NOT reply immediately. Draft in Slack <span className="font-mono bg-slate-200 px-1 rounded">#war-room</span>.</li>
                    <li><span className="font-bold text-indigo-600">RESPOND:</span> Wait for Head of Strategy approval.
                      <ul className="list-[circle] list-inside ml-4 mt-1">
                        <li>If troll: Ignore/Hide.</li>
                        <li>If legitimate: Acknowledge, Apologize, Act.</li>
                      </ul>
                    </li>
                  </ul>
                </div>

                <div className="p-4 bg-slate-50 rounded-2xl border border-slate-100">
                  <h3 className="font-bold text-slate-800 mb-2">3. SECURITY LOCKDOWN (Account Hacked)</h3>
                  <ol className="list-decimal list-inside text-slate-600 space-y-1 ml-2">
                    <li>Change passwords via 1Password immediately.</li>
                    <li>Revoke third-party app access.</li>
                    <li>Notify Client PoC via PHONE (not email).</li>
                    <li>Report to <span className="text-indigo-600 font-medium">it-support@nebula.in</span>.</li>
                  </ol>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Right Sidebar Mockup (Hidden on smaller screens) */}
        <div className="w-72 bg-white border-l border-slate-50 p-6 hidden xl:block">
          <div className="flex justify-between items-center mb-8">
            <h3 className="font-bold text-slate-800">Company Tools</h3>
          </div>
          <div className="space-y-4">
            <div className="bg-slate-50 p-4 rounded-2xl flex items-center justify-between group cursor-pointer hover:bg-indigo-50 transition-colors">
              <div className="flex items-center space-x-3">
                <div className="w-10 h-10 bg-[#4A154B] rounded-xl flex items-center justify-center text-white font-bold"><MessageSquare size={18} /></div>
                <div>
                  <h4 className="font-bold text-slate-700 text-sm">Slack</h4>
                  <p className="text-[10px] text-slate-400">Communication</p>
                </div>
              </div>
            </div>
            <div className="bg-slate-50 p-4 rounded-2xl flex items-center justify-between group cursor-pointer hover:bg-blue-50 transition-colors">
              <div className="flex items-center space-x-3">
                <div className="w-10 h-10 bg-[#0052CC] rounded-xl flex items-center justify-center text-white font-bold"><CheckCircle size={18} /></div>
                <div>
                  <h4 className="font-bold text-slate-700 text-sm">Jira</h4>
                  <p className="text-[10px] text-slate-400">Project Mgmt</p>
                </div>
              </div>
            </div>
            <div className="bg-slate-50 p-4 rounded-2xl flex items-center justify-between group cursor-pointer hover:bg-slate-200 transition-colors">
              <div className="flex items-center space-x-3">
                <div className="w-10 h-10 bg-black rounded-xl flex items-center justify-center text-white font-bold"><FileText size={18} /></div>
                <div>
                  <h4 className="font-bold text-slate-700 text-sm">Notion</h4>
                  <p className="text-[10px] text-slate-400">Documentation</p>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    );
  };

  const LoginView = () => {
    const [email, setEmail] = useState('');
    const [password, setPassword] = useState('');
    const [showPassword, setShowPassword] = useState(false);

    return (
      <div className="p-10 space-y-6 animate-in fade-in slide-in-from-bottom-4 duration-500">
        <div className="text-center space-y-2">
          <h2 className="text-2xl font-bold text-slate-800 tracking-tight">Nebula Workspace</h2>
          <p className="text-slate-500 text-sm">Enter your enterprise credentials to continue</p>
        </div>
        <div className="space-y-4">
          <div className="group relative">
            <Mail className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-400 group-focus-within:text-indigo-500 w-5 h-5 transition-colors" />
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="name@nebula.in"
              className="w-full pl-12 pr-4 py-3.5 bg-slate-50 border border-slate-200 rounded-2xl focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 focus:bg-white focus:outline-none transition-all"
            />
          </div>
          <div className="group relative">
            <Lock className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-400 group-focus-within:text-indigo-500 w-5 h-5 transition-colors" />
            <input
              type={showPassword ? "text" : "password"}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••"
              className="w-full pl-12 pr-12 py-3.5 bg-slate-50 border border-slate-200 rounded-2xl focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 focus:bg-white focus:outline-none transition-all"
            />
            <button
              type="button"
              onClick={() => setShowPassword(!showPassword)}
              className="absolute right-4 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 transition-colors"
            >
              {showPassword ? <EyeOff className="w-5 h-5" /> : <Eye className="w-5 h-5" />}
            </button>
          </div>
          <button
            onClick={() => email && handleLogin(email, password)}
            disabled={!email || loading}
            className="w-full bg-indigo-600 text-white py-4 rounded-2xl font-bold text-lg hover:bg-indigo-700 active:scale-[0.98] transition-all flex items-center justify-center space-x-2 disabled:opacity-50 shadow-lg shadow-indigo-100"
          >
            {loading ? <RefreshCw className="w-5 h-5 animate-spin" /> : <span>Sign In</span>}
            {!loading && <ChevronRight className="w-5 h-5" />}
          </button>
        </div>
      </div>
    );
  };

  const RoleSelectionView = () => (
    <div className="p-10 space-y-8 animate-in fade-in zoom-in-95 duration-500 text-center">
      <div className="space-y-2">
        <h2 className="text-2xl font-bold text-slate-800">Identify Your Path</h2>
        <p className="text-slate-500">Welcome {state.email}. Choose your role to build your curriculum.</p>
      </div>
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {[
          { role: UserRole.DEVELOPER, icon: Code, title: "Developer", desc: "Engineering & Architecture", color: "indigo" },
          { role: UserRole.SALES_HR, icon: Users, title: "Sales / HR", desc: "Growth & Culture", color: "pink" }
        ].map((item) => (
          <button
            key={item.role}
            onClick={() => selectRole(item.role)}
            disabled={loading}
            className="group p-6 text-left border-2 border-slate-100 rounded-3xl hover:border-indigo-500 hover:bg-indigo-50 transition-all flex flex-col space-y-4 disabled:opacity-50"
          >
            <div className={`w-12 h-12 bg-${item.color}-100 rounded-2xl flex items-center justify-center text-${item.color}-600 group-hover:bg-indigo-600 group-hover:text-white transition-colors`}>
              {loading && state.role === item.role ? <RefreshCw className="w-6 h-6 animate-spin" /> : <item.icon className="w-6 h-6" />}
            </div>
            <div>
              <h3 className="text-lg font-bold text-slate-800">{item.title}</h3>
              <p className="text-sm text-slate-500">{item.desc}</p>
            </div>
          </button>
        ))}
      </div>
      <button onClick={handleLogout} className="text-slate-400 text-sm font-bold flex items-center justify-center space-x-2 mx-auto hover:text-red-500 transition-colors">
        <LogOut className="w-4 h-4" />
        <span>Use different account</span>
      </button>
    </div>
  );

  const IntroductionView = () => (
    <div className="p-10 space-y-8 animate-in fade-in duration-700">
      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <div className="bg-slate-100 px-4 py-2 rounded-full text-[10px] font-black uppercase tracking-tighter text-slate-500 flex items-center space-x-2">
            <Users className="w-3 h-3" />
            <span>{state.role} Path</span>
          </div>
          <button onClick={handleLogout} className="text-slate-400 hover:text-red-500 transition-colors p-2">
            <LogOut className="w-5 h-5" />
          </button>
        </div>
        {state.isReturningUser && (
          <div className="bg-emerald-50 text-emerald-800 p-4 rounded-2xl border border-emerald-100 text-sm font-bold flex items-center justify-between">
            <div className="flex items-center space-x-3">
              <History className="w-5 h-5" />
              <span>Welcome back! Progress synced from Database.</span>
            </div>
            <div className="bg-emerald-600 text-white px-2 py-0.5 rounded text-[10px] uppercase">Live</div>
          </div>
        )}
        <div className="prose prose-indigo max-w-none text-slate-700 leading-relaxed">
          <div className="space-y-6">
            <div className="whitespace-pre-wrap text-lg italic bg-indigo-50 p-7 rounded-3xl border border-indigo-100 text-indigo-900 shadow-sm relative overflow-hidden">
              <Sparkles className="absolute -right-2 -top-2 w-16 h-16 text-indigo-200 opacity-30" />
              "{content}"
            </div>
            <div className="bg-slate-50 p-6 rounded-2xl border border-slate-100">
              <h3 className="text-xs font-bold text-slate-400 uppercase tracking-widest mb-4 flex items-center justify-between">
                <span>Modules to Complete:</span>
                {syncing && <CloudUpload className="w-3 h-3 animate-bounce text-indigo-400" />}
              </h3>
              <div className="space-y-2.5">
                {state.topics.map((t, i) => (
                  <div key={i} className={`flex items-center space-x-3 ${i < state.topicIndex ? 'text-emerald-600' : i === state.topicIndex ? 'text-indigo-600' : 'text-slate-400'}`}>
                    <div className={`w-6 h-6 rounded-full flex items-center justify-center text-[10px] font-bold border ${i < state.topicIndex ? 'bg-emerald-100 border-emerald-200' : i === state.topicIndex ? 'bg-indigo-100 border-indigo-200 ring-2 ring-indigo-100' : 'bg-white border-slate-200'}`}>
                      {i < state.topicIndex ? <CheckCircle className="w-3 h-3" /> : i + 1}
                    </div>
                    <span className={`text-sm ${i === state.topicIndex ? 'font-bold' : 'font-medium'}`}>{t}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      </div>
      <button
        onClick={startLearning}
        disabled={loading}
        className="w-full bg-indigo-600 text-white py-4 rounded-2xl font-bold text-lg hover:bg-indigo-700 active:scale-[0.98] transition-all flex items-center justify-center space-x-2 shadow-xl shadow-indigo-50 disabled:opacity-70 disabled:cursor-wait"
      >
        {loading ? <RefreshCw className="w-5 h-5 animate-spin" /> : (
          <>
            <span>{state.topicIndex > 0 ? 'Resume Training' : 'Launch Onboarding'}</span>
            <BookOpen className="w-5 h-5" />
          </>
        )}
      </button>
    </div>
  );

  const LearningView = () => {
    const progress = ((state.topicIndex + 1) / state.topics.length) * 100;
    return (
      <div className="p-10 space-y-8 animate-in fade-in duration-500">
        <div className="flex items-center justify-between">
          <div className="flex items-center space-x-3">
            <div className="w-10 h-10 bg-indigo-100 rounded-full flex items-center justify-center text-indigo-600 font-bold text-sm shadow-inner">
              {state.topicIndex + 1}
            </div>
            <div>
              <h2 className="text-xl font-bold text-slate-800 leading-tight">{state.topics[state.topicIndex]}</h2>
              <p className="text-[10px] text-slate-400 font-bold uppercase tracking-widest">Section {state.topicIndex + 1}</p>
            </div>
          </div>
          <div className="text-right">
            <span className="text-slate-800 text-sm font-black">{Math.round(progress)}%</span>
            <div className="text-[10px] text-slate-400 font-bold uppercase">Complete</div>
          </div>
        </div>
        <div className="w-full bg-slate-100 h-2.5 rounded-full overflow-hidden shadow-inner">
          <div className="bg-indigo-600 h-full transition-all duration-700 ease-out shadow-sm" style={{ width: `${progress}%` }} />
        </div>
        <div className="min-h-[200px] bg-white p-7 rounded-3xl border border-slate-100 shadow-sm prose prose-slate max-w-none">
          {loading ? (
            <div className="animate-pulse space-y-4">
              <div className="h-4 bg-slate-100 rounded w-3/4"></div>
              <div className="h-4 bg-slate-100 rounded w-full"></div>
              <div className="h-4 bg-slate-100 rounded w-5/6"></div>
            </div>
          ) : (
            <div className="prose prose-slate prose-lg max-w-none text-slate-700 leading-relaxed">
              <ReactMarkdown>{content}</ReactMarkdown>
            </div>
          )}
        </div>
        <button
          onClick={nextTopic}
          disabled={loading || syncing}
          className="w-full bg-indigo-600 text-white py-4.5 rounded-2xl font-bold text-lg hover:bg-indigo-700 flex items-center justify-center space-x-2 shadow-lg shadow-indigo-50 disabled:opacity-70 disabled:cursor-wait"
        >
          <span>{state.topicIndex + 1 === state.topics.length ? 'Assessment' : 'Next Module'}</span>
          {(loading || syncing) ? <RefreshCw className="w-5 h-5 animate-spin" /> : <ChevronRight className="w-5 h-5" />}
        </button>
      </div>
    );
  };

  const LearningCompletedView = () => (
    <div className="p-10 space-y-8 animate-in fade-in zoom-in-95 duration-500 text-center">
      <div className="space-y-6">
        <div className="w-24 h-24 bg-indigo-50 rounded-full flex items-center justify-center mx-auto text-indigo-600 mb-6">
          <BookOpen className="w-12 h-12" />
        </div>
        <h2 className="text-3xl font-bold text-slate-800">Learning Completed!</h2>
        <p className="text-slate-500 text-lg max-w-md mx-auto">
          You have successfully reviewed all the modules for the <span className="font-bold text-indigo-600">{state.role}</span> path.
        </p>
        <p className="text-slate-400 text-sm">
          You are now ready to take the final assessment. You need a score of 70% or higher to pass.
        </p>

        <button
          onClick={startQuiz}
          disabled={loading}
          className="w-full bg-indigo-600 text-white py-4.5 rounded-2xl font-bold text-lg hover:bg-indigo-700 hover:shadow-xl hover:-translate-y-1 transition-all flex items-center justify-center space-x-2 shadow-lg shadow-indigo-100 mt-8 disabled:opacity-70 disabled:cursor-wait disabled:transform-none"
        >
          {loading ? <RefreshCw className="w-5 h-5 animate-spin" /> : (
            <>
              <span>Start Assessment</span>
              <Brain className="w-5 h-5" />
            </>
          )}
        </button>
      </div>
    </div>
  );

  const QuizView = () => {
    const currentQ = state.quizQuestions[state.currentQuizIndex];

    if (!currentQ) return <div className="p-20 text-center space-y-4">
      <RefreshCw className="animate-spin w-12 h-12 mx-auto text-indigo-500 opacity-50" />
      <p className="text-slate-400 font-bold text-sm uppercase">Curating your final exam...</p>
    </div>;

    const isSelected = (opt: string) => state.selectedAnswer === opt;

    return (
      <div className="p-10 space-y-8 animate-in slide-in-from-right-12 duration-500">
        <div className="space-y-4 text-center">
          <div className="w-14 h-14 bg-indigo-50 rounded-2xl flex items-center justify-center mx-auto text-indigo-600">
            <Brain className="w-8 h-8" />
          </div>
          <h2 className="text-xl font-bold text-slate-800 leading-snug px-4">{currentQ.q}</h2>

          {/* Live Score Display */}
          {state.currentScorePercentage !== undefined && (
            <div className="flex justify-center mb-2">
              <div className="bg-emerald-50 text-emerald-700 px-4 py-1.5 rounded-full text-sm font-bold shadow-sm border border-emerald-100 animate-in fade-in zoom-in">
                Current Score: {state.currentScorePercentage}%
              </div>
            </div>
          )}

          {/* Note replacing the counter */}
          <div className="flex items-center justify-center space-x-2">
            <div className="px-3 py-1 bg-yellow-50 text-yellow-700 rounded-full text-xs font-bold border border-yellow-100 flex items-center space-x-1">
              <AlertCircle className="w-3 h-3" />
              <span>Pass mark: {PASS_SCORE_PERCENTAGE}% for minimum of 10 questions</span>
            </div>
          </div>
        </div>

        <div className="grid gap-3.5">
          {currentQ.options.map((opt, i) => (
            <button
              key={i}
              onClick={() => setState(prev => ({ ...prev, selectedAnswer: opt }))}
              className={`p-5 text-left border-2 rounded-2xl transition-all font-medium group flex justify-between items-center ${isSelected(opt)
                ? 'bg-indigo-50 border-indigo-500 text-indigo-900 shadow-md transform scale-[1.01]'
                : 'bg-white border-slate-100 text-slate-700 hover:border-indigo-200 hover:bg-slate-50'
                }`}
            >
              <span>{opt}</span>
              <div className={`w-5 h-5 rounded-full border-2 transition-colors flex items-center justify-center ${isSelected(opt) ? 'border-indigo-500 bg-indigo-500' : 'border-slate-200'
                }`}>
                {isSelected(opt) && <div className="w-2 h-2 bg-white rounded-full" />}
              </div>
            </button>
          ))}
        </div>

        <button
          onClick={() => state.selectedAnswer && handleAnswer(state.selectedAnswer)}
          disabled={!state.selectedAnswer || loading}
          className="w-full bg-slate-900 text-white py-4.5 rounded-2xl font-bold text-lg hover:bg-black disabled:opacity-50 disabled:cursor-not-allowed transition-all shadow-xl flex items-center justify-center space-x-2"
        >
          {loading ? <RefreshCw className="w-5 h-5 animate-spin" /> : <span>Submit Answer</span>}
        </button>
      </div>
    );
  };

  const ResultView = () => {
    const percentage = state.finalPercentage !== undefined
      ? state.finalPercentage
      : Math.round((state.score / (state.quizQuestions.length || 1)) * 100);
    const passed = percentage >= PASS_SCORE_PERCENTAGE;
    const isPerfect = percentage === 100;

    return (
      <div className="p-12 text-center space-y-8 animate-in zoom-in-95 duration-700">
        <div className={`w-24 h-24 mx-auto rounded-[2rem] flex items-center justify-center shadow-xl ${passed ? 'bg-emerald-100 text-emerald-600' : 'bg-orange-100 text-orange-600'}`}>
          {passed ? <Trophy className="w-12 h-12" /> : <AlertCircle className="w-12 h-12" />}
        </div>
        <div>
          <h2 className="text-3xl font-black text-slate-800">{passed ? "Onboarding Certified" : "Certification Pending"}</h2>
          <p className="text-slate-500 mt-2 font-medium">Assessment for {state.email}</p>
        </div>

        {state.congratsMessage ? (
          <div className="bg-emerald-50 p-6 rounded-2xl border border-emerald-100 text-emerald-800">
            <p className="text-lg whitespace-pre-wrap">{state.congratsMessage}</p>
          </div>
        ) : (
          <div className="bg-slate-50 p-10 rounded-[2.5rem] border border-slate-100 relative overflow-hidden">
            <div className="text-6xl font-black text-slate-800 mb-2">{percentage}%</div>
            <p className="text-slate-400 text-xs font-bold uppercase tracking-widest">Knowledge Quotient</p>
            {passed && <Sparkles className="absolute -right-4 -bottom-4 w-20 h-20 text-indigo-500 opacity-10" />}
          </div>
        )}

        {passed ? (
          <div className="space-y-4">
            <div className="bg-indigo-50 p-4 rounded-2xl flex items-center space-x-3 text-indigo-700 text-sm font-medium border border-indigo-100">
              <CheckCircle className="w-5 h-5 flex-shrink-0" />
              <p>Welcome to Nebula Innovations! Your digital signature has been recorded.</p>
            </div>

            {/* Added Retake Button even if passed? User asked for it. "And a 'Retake Test' button which will restart quiz." */}
            <button
              onClick={startQuiz}
              disabled={loading}
              className="text-indigo-600 font-bold hover:underline text-sm flex items-center justify-center space-x-2 disabled:opacity-50 disabled:no-underline"
            >
              {loading ? <RefreshCw className="w-4 h-4 animate-spin" /> : <span>Retake Assessment</span>}
            </button>
          </div>
        ) : (
          <button
            onClick={startQuiz}
            disabled={loading}
            className="w-full bg-slate-900 text-white py-4 rounded-2xl font-bold text-lg hover:bg-black transition-all shadow-xl flex items-center justify-center space-x-2 disabled:opacity-70 disabled:cursor-wait"
          >
            {loading ? <RefreshCw className="w-5 h-5 animate-spin" /> : (
              <>
                <RefreshCw className="w-5 h-5" />
                <span>Retake Assessment</span>
              </>
            )}
          </button>
        )}
      </div>
    );
  };


  const renderPhase = () => {
    switch (state.currentPhase) {
      case OnboardingPhase.HOME: return <HomeView />;
      case OnboardingPhase.LOGIN: return <LoginView />;
      case OnboardingPhase.ROLE_SELECTION: return <RoleSelectionView />;
      case OnboardingPhase.WELCOME: return <IntroductionView />;
      case OnboardingPhase.LEARNING: return <LearningView />;
      case OnboardingPhase.LEARNING_COMPLETED: return <LearningCompletedView />;
      case OnboardingPhase.QUIZ: return <QuizView />;
      case OnboardingPhase.RESULT: return <ResultView />;
      default: return <div className="p-20 text-center"><RefreshCw className="animate-spin w-8 h-8 mx-auto text-slate-300" /></div>;
    }
  };

  if (state.currentPhase === OnboardingPhase.HOME) {
    return <HomeView />;
  }

  return (
    <Layout>
      {error && (
        <div className="bg-red-50 text-red-600 px-6 py-4 flex items-center justify-between animate-in slide-in-from-top-4 border-b border-red-100">
          <div className="flex items-center space-x-3">
            <AlertCircle className="w-5 h-5" />
            <span className="text-sm font-bold">{error}</span>
          </div>
          <button onClick={() => setError(null)} className="text-[10px] font-black uppercase bg-red-100 px-2 py-1 rounded hover:bg-red-200 transition-colors">Dismiss</button>
        </div>
      )}
      {renderPhase()}
    </Layout>
  );
};

export default App;
