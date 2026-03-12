import React, { useState, useEffect } from 'react';
// Lưu ý: Nếu chạy trên máy tính (local), bạn dùng: import { createClient } from '@supabase/supabase-js';
// Dưới đây là link CDN dùng để chạy trực tiếp trên môi trường Canvas này:
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';
import { 
  Briefcase, Users, LayoutDashboard, Settings, LogOut, 
  Plus, Search, Calendar, MapPin, UploadCloud, FileText, 
  ChevronDown, Mail, MessageSquare, CheckCircle2, 
  XCircle, Sparkles, Send, Clock, ChevronLeft, MoreVertical,
  Loader2, Filter, Download
} from 'lucide-react';

// ==========================================
// CẤU HÌNH SUPABASE & 4 N8N WEBHOOKS
// ==========================================
// THAY THẾ BẰNG URL VÀ KEY SUPABASE CỦA BẠN
const SUPABASE_URL = import.meta.env.VITE_SUPABASE_URL;
const SUPABASE_ANON_KEY = import.meta.env.VITE_SUPABASE_ANON_KEY;
const supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY);

const SERVING_API_URL = "https://rosarosaaa.app.n8n.cloud/webhook/cv-score";
const GENERATE_JD_WEBHOOK_URL = "https://rosarosaaa.app.n8n.cloud/webhook/jd-generator";
const SEND_MAIL_WEBHOOK_URL = "https://rosarosaaa.app.n8n.cloud/webhook/send-mail";
const CHAT_CV_WEBHOOK_URL = "https://rosarosaaa.app.n8n.cloud/webhook/chat-cv";

export default function App() {
  // --- AUTH STATES ---
  const [session, setSession] = useState(null);
  const [authEmail, setAuthEmail] = useState('');
  const [authPassword, setAuthPassword] = useState('');
  const [authLoading, setAuthLoading] = useState(false);
  const [isSignUp, setIsSignUp] = useState(false);

  // --- STATES CHUNG ---
  const [view, setView] = useState('dashboard');
  const [tab, setTab] = useState('review');
  const [expandedId, setExpandedId] = useState(null);
  
  // Data States
  const [campaigns, setCampaigns] = useState([]);
  const [candidates, setCandidates] = useState([]);
  
  // Form States
  const [currentJdId, setCurrentJdId] = useState(null);
  const [jdTitle, setJdTitle] = useState('');
  const [jdText, setJdText] = useState('');
  const [aiPrompt, setAiPrompt] = useState('');
  
  // Loading States
  const [isGenerating, setIsGenerating] = useState(false);
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [progress, setProgress] = useState({ current: 0, total: 0, text: '' });
  const [uploadedFiles, setUploadedFiles] = useState([]);

  // Interactive States (Cho Email & Chat)
  const [chatInputs, setChatInputs] = useState({});
  const [aiChatLogs, setAiChatLogs] = useState({});
  const [isChatting, setIsChatting] = useState({});
  const [interviewTimes, setInterviewTimes] = useState({});

  // --- LIFECYCLE: Khởi tạo Auth & Fetch Data ---
  useEffect(() => {
    // Kiểm tra session hiện tại
    supabase.auth.getSession().then(({ data: { session } }) => {
      setSession(session);
    });

    // Lắng nghe thay đổi trạng thái đăng nhập
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
      setSession(session);
    });

    return () => subscription.unsubscribe();
  }, []);

  useEffect(() => {
    if (session) {
      if (view === 'dashboard') {
        fetchCampaigns();
      } else if (view === 'detail' && currentJdId) {
        fetchCandidates(currentJdId);
      }
    }
  }, [view, currentJdId, session]);

  // --- AUTH ACTIONS ---
  const handleAuth = async (e) => {
    e.preventDefault();
    setAuthLoading(true);
    try {
      if (isSignUp) {
        const { error } = await supabase.auth.signUp({
          email: authEmail,
          password: authPassword,
        });
        if (error) throw error;
        alert('Đăng ký thành công! Vui lòng kiểm tra email để xác nhận (nếu có bật xác nhận) hoặc đăng nhập ngay.');
        setIsSignUp(false);
      } else {
        const { error } = await supabase.auth.signInWithPassword({
          email: authEmail,
          password: authPassword,
        });
        if (error) throw error;
      }
    } catch (error) {
      alert(`Lỗi xác thực: ${error.message}`);
    } finally {
      setAuthLoading(false);
    }
  };

  const handleLogout = async () => {
    await supabase.auth.signOut();
    setCampaigns([]);
    setCandidates([]);
  };

  const fetchCampaigns = async () => {
    if (!session) return;
    try {
      const { data, error } = await supabase
        .from('job_descriptions')
        .select('*')
        .eq('hr_id', session.user.id) // Chỉ lấy chiến dịch của user này
        .order('created_at', { ascending: false });
      
      if (error) throw error;
      setCampaigns(data || []);
    } catch (error) {
      console.error("Lỗi tải chiến dịch:", error.message);
    }
  };

  const fetchCandidates = async (jdId) => {
    try {
      const { data, error } = await supabase
        .from('screening_results')
        .select('*, candidates(full_name, email, phone)')
        .eq('jd_id', jdId)
        .order('match_score', { ascending: false });
        
      if (error) throw error;
      setCandidates(data || []);
    } catch (error) {
      console.error("Lỗi tải ứng viên:", error.message);
    }
  };

  // --- ACTION 1: Tạo JD bằng n8n AI ---
  const handleGenerateJD = async () => {
    if (!aiPrompt) return alert("Vui lòng nhập yêu cầu cho AI.");
    setIsGenerating(true);
    
    try {
      const response = await fetch(GENERATE_JD_WEBHOOK_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ prompt: aiPrompt })
      });
      
      const data = await response.json();
      
      let generatedText = "";
      if (data.generated_jd) generatedText = data.generated_jd;
      else if (Array.isArray(data) && data.length > 0) generatedText = data[0].generated_jd || Object.values(data[0])[0];
      else generatedText = JSON.stringify(data);
      
      setJdText(generatedText.replace(/```markdown/g, '').replace(/```/g, '').trim());
    } catch (error) {
      console.error("Lỗi gọi AI sinh JD:", error);
      alert("Lỗi kết nối tới n8n Webhook.");
    } finally {
      setIsGenerating(false);
    }
  };

  // --- HÀM TRÍCH XUẤT VĂN BẢN TỪ FILE THẬT (TXT / PDF / IMAGE) ---
  const extractTextFromFile = async (file) => {
    // 1. Nếu là file Text (.txt)
    if (file.type === 'text/plain') {
      return await file.text();
    }

    // 2. Nếu là file Ảnh (PNG, JPG, JPEG) - Dùng Tesseract OCR
    if (file.type.startsWith('image/')) {
      try {
        const Tesseract = await import('tesseract.js');
        const result = await Tesseract.recognize(file, 'vie+eng', {
          logger: m => console.log("Tiến trình OCR:", m.status, Math.round(m.progress * 100) + "%")
        });
        return result.data.text.trim();
      } catch (error) {
        console.error("Lỗi trích xuất Text từ Ảnh:", error);
        throw new Error(`Không thể đọc chữ từ ảnh: ${file.name}. Lỗi: ${error.message}`);
      }
    }

    // 3. Nếu là file PDF (.pdf) - Sử dụng thư viện pdfjs-dist
    if (file.type === 'application/pdf') {
      try {
        const pdfjsLib = await import('pdfjs-dist');
        
        // Nhận diện chuẩn version 4.x và 5.x trở lên để dùng đuôi .mjs
        const majorVersion = parseInt(pdfjsLib.version.split('.')[0], 10);
        const ext = majorVersion >= 4 ? 'mjs' : 'js';
        pdfjsLib.GlobalWorkerOptions.workerSrc = `https://unpkg.com/pdfjs-dist@${pdfjsLib.version}/build/pdf.worker.min.${ext}`;

        const arrayBuffer = await file.arrayBuffer();
        const data = new Uint8Array(arrayBuffer);
        
        const loadingTask = pdfjsLib.getDocument({ data });
        const pdf = await loadingTask.promise;
        let fullText = '';

        for (let i = 1; i <= pdf.numPages; i++) {
          const page = await pdf.getPage(i);
          const textContent = await page.getTextContent();
          const pageText = textContent.items.map(item => item.str).join(' ');
          fullText += pageText + '\n';
        }
        
        return fullText.trim();
      } catch (error) {
        console.error("Lỗi trích xuất Text từ PDF:", error);
        throw new Error(`Lỗi khi đọc PDF (${file.name}): ${error.message || "File có thể bị mã hóa"}`);
      }
    }

    throw new Error(`Hệ thống chưa hỗ trợ định dạng file này: ${file.name}. Chỉ hỗ trợ PDF, TXT và Ảnh (PNG/JPG).`);
  };

  // --- ACTION 2: Phân tích CV qua n8n & Lưu Supabase ---
  const handleAnalyzePipeline = async () => {
    if (!jdTitle || !jdText) return alert("Vui lòng nhập đủ Tiêu đề và Nội dung JD.");
    if (uploadedFiles.length === 0) return alert("Vui lòng tải lên ít nhất 1 file CV.");
    
    setIsAnalyzing(true);
    setProgress({ current: 0, total: uploadedFiles.length, text: 'Đang khởi tạo...' });

    try {
      let jdId = currentJdId;
      
      // 1. LƯU JOB DESCRIPTION VÀO SUPABASE (NẾU CHƯA CÓ)
      if (!jdId) {
        const { data: newJd, error: jdError } = await supabase
          .from('job_descriptions')
          .insert([{ 
            title: jdTitle, 
            description_text: jdText,
            hr_id: session.user.id
          }])
          .select();
          
        if (jdError) {
           if (jdError.message.includes('row-level security')) {
             throw new Error(`Bảng "job_descriptions" đang bị khóa RLS. Vui lòng kiểm tra quyền trên Supabase!`);
           }
           throw new Error(`Lỗi tạo chiến dịch: ${jdError.message}`);
        }
        if (!newJd || newJd.length === 0) throw new Error("Không lấy được ID Chiến dịch. Vui lòng kiểm tra quyền RLS của bảng job_descriptions.");
        
        jdId = newJd[0].id;
        setCurrentJdId(jdId);
      }

      // 2. VÒNG LẶP XỬ LÝ TỪNG ỨNG VIÊN
      for (let i = 0; i < uploadedFiles.length; i++) {
        const file = uploadedFiles[i];
        const candidateName = file.name.replace(".pdf", "").replace(".txt", "");
        setProgress({ current: i + 1, total: uploadedFiles.length, text: `Đang tạo hồ sơ: ${file.name}` });

        // TẠO ỨNG VIÊN MỚI TRONG DATABASE
        const { data: candData, error: candError } = await supabase
          .from('candidates')
          .insert([{ full_name: candidateName, email: 'Đang xử lý...', phone: 'Đang xử lý...' }])
          .select();
          
        // Bắt lỗi RLS thân thiện
        if (candError) {
          if (candError.message.includes('row-level security')) {
            throw new Error(`Supabase đang chặn quyền thêm Ứng viên (Lỗi RLS). Vui lòng chạy lệnh SQL cấp quyền cho bảng "candidates"!`);
          }
          throw new Error(`Lỗi lưu Data Ứng viên: ${candError.message}`);
        }
        
        if (!candData || candData.length === 0) throw new Error(`Database chặn lấy dữ liệu. Không thể đọc ID của ${candidateName}`);
        
        const candId = candData[0].id;

        // BÓC TÁCH CHỮ TỪ FILE
        setProgress({ current: i + 1, total: uploadedFiles.length, text: `Đang trích xuất chữ: ${file.name}` });
        const cvText = await extractTextFromFile(file);

        setProgress({ current: i + 1, total: uploadedFiles.length, text: `AI Đang phân tích: ${file.name}` });

        // GỬI CHỮ SANG N8N ĐỂ XỬ LÝ
        const n8nResponse = await fetch(SERVING_API_URL, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            candidate_id: file.name,
            cv_text: cvText,
            jd_text: jdText
          })
        });

        const n8nData = await n8nResponse.json();
        const result = Array.isArray(n8nData) ? n8nData[0] : n8nData;
        const extracted = result.extracted_info || {};

        // LƯU KẾT QUẢ VÀO BẢNG SCREENING_RESULTS
        const { error: resultError } = await supabase.from('screening_results').insert([{
          jd_id: jdId,
          candidate_id: candId,
          cv_parsed_text: cvText,
          match_score: parseFloat(result.match_score) || 0.0,
          match_level: result.match_level || 'Unknown',
          candidate_name: candidateName,
          candidate_email: extracted.email || 'N/A',
          candidate_phone: extracted.phone || 'N/A',
          candidate_social_link: extracted.social_link || 'N/A',
          short_summary: extracted.short_summary || 'N/A',
          status: 'Pending'
        }]);

        if (resultError) throw new Error(`Lỗi lưu điểm số: ${resultError.message}`);
      }

      alert("Hoàn tất phân tích CV!");
      setTab('review');
      fetchCandidates(jdId);
    } catch (error) {
      console.error("Lỗi Pipeline:", error);
      alert(`Đã xảy ra lỗi: ${error.message}`);
    } finally {
      setIsAnalyzing(false);
      setProgress({ current: 0, total: 0, text: '' });
      setUploadedFiles([]);
    }
  };

  // --- ACTION 3: Gửi Email tự động qua n8n ---
  const handleSendMail = async (cand, action) => {
    const newStatus = action === 'approve' ? 'Shortlisted' : 'Rejected';
    const interviewTime = interviewTimes[cand.id] || '';

    try {
      // 1. Cập nhật trạng thái Supabase
      const { error } = await supabase
        .from('screening_results')
        .update({ status: newStatus })
        .eq('id', cand.id);

      if (error) throw error;

      // 2. Cập nhật giao diện
      setCandidates(candidates.map(c => c.id === cand.id ? { ...c, status: newStatus } : c));

      // 3. Gọi n8n Webhook Gửi Mail
      await fetch(SEND_MAIL_WEBHOOK_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: action,
          candidate_name: cand.candidate_name,
          email: cand.candidate_email,
          job_title: jdTitle,
          interview_time: interviewTime
        })
      });
      alert(`Đã xử lý và kích hoạt n8n gửi email cho ${cand.candidate_name}!`);
    } catch (error) {
      console.error("Lỗi gửi mail:", error);
      alert("Lỗi khi cập nhật trạng thái hoặc gọi n8n.");
    }
  };

  // --- ACTION 4: Hỏi đáp AI về CV ---
  const handleChatWithCV = async (candId, cvText) => {
    const question = chatInputs[candId];
    if (!question) return;

    setIsChatting(prev => ({ ...prev, [candId]: true }));
    try {
      const response = await fetch(CHAT_CV_WEBHOOK_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ question, cv_text: cvText })
      });
      
      const data = await response.json();
      let answer = "Không thể đọc phản hồi từ AI";
      
      if (data.answer) answer = data.answer;
      else if (Array.isArray(data) && data.length > 0) answer = data[0].answer || Object.values(data[0])[0];
      else answer = JSON.stringify(data);

      setAiChatLogs(prev => ({ ...prev, [candId]: answer }));
    } catch (error) {
      console.error("Lỗi Chat CV:", error);
      setAiChatLogs(prev => ({ ...prev, [candId]: "Lỗi kết nối tới n8n Chat Webhook." }));
    } finally {
      setIsChatting(prev => ({ ...prev, [candId]: false }));
      setChatInputs(prev => ({ ...prev, [candId]: '' }));
    }
  };

  // ========================================================================
  // RENDER: LOGIN SCREEN (Nếu chưa đăng nhập)
  // ========================================================================
  if (!session) {
    return (
      <div className="min-h-screen bg-[#020617] flex items-center justify-center p-4 relative overflow-hidden font-sans">
        {/* Background Aura Effects */}
        <div className="absolute top-0 left-1/4 w-[500px] h-[500px] bg-indigo-600/20 rounded-full blur-[120px] pointer-events-none animate-aura-pulse"></div>
        <div className="absolute bottom-0 right-1/4 w-[400px] h-[400px] bg-purple-600/20 rounded-full blur-[100px] pointer-events-none animate-aura-pulse" style={{ animationDelay: '2s' }}></div>

        <div className="w-full max-w-md bg-slate-900/60 backdrop-blur-xl border border-white/10 rounded-[2rem] p-10 shadow-2xl relative z-10">
          <div className="text-center mb-10">
            <div className="bg-indigo-600 w-16 h-16 rounded-2xl shadow-[0_0_30px_rgba(79,70,229,0.5)] flex items-center justify-center mx-auto mb-5">
              <Briefcase size={32} className="text-white" />
            </div>
            <h1 className="text-3xl font-black tracking-tighter text-white">FlowATS</h1>
            <p className="text-indigo-400 font-bold uppercase tracking-[0.2em] text-xs mt-2">Enterprise Access</p>
          </div>

          <form onSubmit={handleAuth} className="space-y-6">
            <div>
              <label className="block text-xs font-black text-slate-500 uppercase tracking-widest mb-2">Email Address</label>
              <input 
                type="email" 
                value={authEmail}
                onChange={e => setAuthEmail(e.target.value)}
                className="w-full bg-black/40 border border-white/10 rounded-xl p-4 text-sm text-white focus:ring-2 focus:ring-indigo-500/50 outline-none transition-all placeholder-slate-600"
                placeholder="hr@company.com"
                required
              />
            </div>
            <div>
              <label className="block text-xs font-black text-slate-500 uppercase tracking-widest mb-2">Password</label>
              <input 
                type="password" 
                value={authPassword}
                onChange={e => setAuthPassword(e.target.value)}
                className="w-full bg-black/40 border border-white/10 rounded-xl p-4 text-sm text-white focus:ring-2 focus:ring-indigo-500/50 outline-none transition-all placeholder-slate-600"
                placeholder="••••••••"
                required
              />
            </div>
            <button 
              type="submit"
              disabled={authLoading}
              className="w-full bg-indigo-600 hover:bg-indigo-500 text-white py-4 rounded-xl font-black text-sm uppercase tracking-widest shadow-[0_0_30px_rgba(79,70,229,0.3)] transition-all hover:-translate-y-1 active:scale-95 disabled:opacity-50 disabled:transform-none flex justify-center items-center gap-2"
            >
              {authLoading ? <Loader2 size={18} className="animate-spin" /> : (isSignUp ? "Create Account" : "Sign In to Workspace")}
            </button>
          </form>

          <div className="mt-8 text-center border-t border-white/5 pt-6">
            <button 
              onClick={() => setIsSignUp(!isSignUp)}
              className="text-xs font-bold text-slate-400 hover:text-indigo-300 transition-colors uppercase tracking-wider"
            >
              {isSignUp ? "Already have an account? Sign In" : "Don't have an account? Sign Up"}
            </button>
          </div>
        </div>
      </div>
    );
  }

  // ========================================================================
  // RENDER: MAIN APP (Nếu đã đăng nhập)
  // ========================================================================

  // --- COMPONENT: Sidebar ---
  const Sidebar = () => (
    <div className="w-64 bg-slate-950/80 backdrop-blur-xl border-r border-white/5 flex flex-col h-screen fixed left-0 top-0 z-50">
      <div className="p-8 flex items-center gap-3">
        <div className="bg-indigo-600 p-2 rounded-xl shadow-[0_0_20px_rgba(79,70,229,0.5)]">
          <Briefcase size={20} className="text-white" />
        </div>
        <div className="flex flex-col">
          <span className="text-xl font-black tracking-tighter text-white">FlowATS</span>
          <span className="text-[10px] font-bold text-indigo-400 uppercase tracking-[0.2em]">Enterprise AI</span>
        </div>
      </div>
      
      <nav className="flex-1 px-4 space-y-2">
        <button 
          onClick={() => { setView('dashboard'); setCurrentJdId(null); }}
          className={`w-full flex items-center gap-3 px-4 py-3 rounded-xl transition-all ${view === 'dashboard' ? 'bg-indigo-500/10 text-indigo-300 border border-indigo-500/20 shadow-[0_0_20px_rgba(99,102,241,0.1)]' : 'text-slate-500 hover:bg-white/5'}`}
        >
          <LayoutDashboard size={18} /> <span className="font-bold text-sm">Dashboard</span>
        </button>
        <button className="w-full flex items-center gap-3 px-4 py-3 rounded-xl text-slate-500 hover:bg-white/5 transition-all">
          <Users size={18} /> <span className="font-bold text-sm">Talent Pool</span>
        </button>
        
        {/* NÚT ĐĂNG XUẤT */}
        <div className="pt-8 mt-8 border-t border-white/5">
          <button 
            onClick={handleLogout}
            className="w-full flex items-center gap-3 px-4 py-3 rounded-xl text-rose-500/70 hover:bg-rose-500/10 hover:text-rose-400 transition-all border border-transparent hover:border-rose-500/20"
          >
            <LogOut size={18} /> <span className="font-bold text-sm">Logout</span>
          </button>
        </div>
      </nav>

      <div className="p-4 m-4 bg-white/5 rounded-2xl border border-white/10 aura-glow transition-all">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-full bg-gradient-to-tr from-indigo-600 to-purple-600 flex items-center justify-center font-black shadow-lg text-white">
            {session.user.email?.charAt(0).toUpperCase()}
          </div>
          <div className="overflow-hidden">
            <p className="text-sm font-black text-white truncate">{session.user.email?.split('@')[0]}</p>
            <p className="text-[10px] text-indigo-400 font-bold uppercase tracking-wider">HR Admin</p>
          </div>
        </div>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-[#020617] flex">
      <div className="fixed top-0 left-1/4 w-[500px] h-[500px] bg-indigo-600/10 rounded-full blur-[120px] pointer-events-none animate-aura-pulse"></div>
      <div className="fixed bottom-0 right-0 w-[400px] h-[400px] bg-purple-600/10 rounded-full blur-[100px] pointer-events-none animate-aura-pulse" style={{ animationDelay: '2s' }}></div>

      <Sidebar />

      <main className="ml-64 flex-1 p-10 relative z-10 text-slate-100">
        {view === 'dashboard' ? (
          <div className="max-w-6xl mx-auto animate-in fade-in slide-in-from-bottom-4 duration-700">
            <header className="flex justify-between items-end mb-12">
              <div>
                <h1 className="text-4xl font-black text-white tracking-tight mb-2">Campaigns Hub</h1>
                <p className="text-slate-500 font-medium">Identify top talent with precision and speed.</p>
              </div>
              <button 
                onClick={() => { 
                  setCurrentJdId(null); 
                  setJdTitle(''); 
                  setJdText(''); 
                  setTab('setup'); 
                  setView('detail'); 
                }}
                className="bg-indigo-600 hover:bg-indigo-500 text-white px-6 py-3 rounded-xl font-black text-sm shadow-[0_0_30px_rgba(79,70,229,0.3)] border border-white/10 transition-all hover:-translate-y-1 active:scale-95"
              >
                + New Campaign
              </button>
            </header>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
              {campaigns.length === 0 && <p className="text-slate-500 col-span-3 text-center py-10 border border-dashed border-white/10 rounded-3xl">Chưa có chiến dịch nào. Hãy tạo mới!</p>}
              
              {campaigns.map(camp => (
                <div 
                  key={camp.id}
                  onClick={() => { 
                    setCurrentJdId(camp.id); 
                    setJdTitle(camp.title);
                    setJdText(camp.description_text);
                    setTab('review');
                    setView('detail'); 
                  }}
                  className="bg-slate-900/40 backdrop-blur-md border border-white/5 rounded-[2rem] p-8 aura-glow transition-all hover:bg-white/5 hover:border-indigo-500/30 group cursor-pointer"
                >
                  <div className="flex justify-between items-start mb-6">
                    <div className="px-3 py-1 bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 text-[10px] font-black uppercase tracking-widest rounded-lg">
                      Active
                    </div>
                    <MoreVertical size={16} className="text-slate-600" />
                  </div>
                  <h3 className="text-xl font-black text-white group-hover:text-indigo-300 transition-colors leading-tight mb-8 truncate">
                    {camp.title}
                  </h3>
                  <div className="flex justify-between items-center text-xs font-bold text-slate-600 border-t border-white/5 pt-6">
                    <span className="flex items-center gap-1.5 text-indigo-400/80 uppercase tracking-tighter">
                      <Calendar size={14}/> {new Date(camp.created_at).toLocaleDateString()}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        ) : (
          <div className="max-w-6xl mx-auto animate-in fade-in duration-500">
            <button 
              onClick={() => { setView('dashboard'); setCurrentJdId(null); }}
              className="text-slate-500 hover:text-white font-bold text-sm mb-8 flex items-center gap-2 transition-all group"
            >
              <ChevronLeft size={18} className="group-hover:-translate-x-1 transition-transform" /> Back
            </button>
            <h1 className="text-4xl font-black text-white mb-10 tracking-tighter drop-shadow-[0_0_15px_rgba(255,255,255,0.1)]">
              {jdTitle || "Create New Campaign"}
            </h1>
            
            <div className="flex gap-4 border-b border-white/5 mb-10">
              <button 
                onClick={() => setTab('setup')}
                className={`px-6 py-4 font-black text-sm uppercase tracking-widest transition-all ${tab === 'setup' ? 'text-indigo-400 border-b-2 border-indigo-500 bg-indigo-500/5 shadow-[0_10px_30px_rgba(99,102,241,0.1)]' : 'text-slate-600 hover:text-slate-300'}`}
              >
                1. Campaign Setup
              </button>
              <button 
                onClick={() => setTab('review')}
                className={`px-6 py-4 font-black text-sm uppercase tracking-widest transition-all ${tab === 'review' ? 'text-indigo-400 border-b-2 border-indigo-500 bg-indigo-500/5 shadow-[0_10px_30px_rgba(99,102,241,0.1)]' : 'text-slate-600 hover:text-slate-300'}`}
              >
                2. Screening Results ({candidates.length})
              </button>
            </div>

            {tab === 'setup' ? (
              <div className="grid grid-cols-1 lg:grid-cols-3 gap-8 animate-in slide-in-from-bottom-4">
                <div className="lg:col-span-2 space-y-6">
                  <div className="bg-slate-900/40 p-8 rounded-[2rem] border border-white/5 shadow-2xl">
                    <label className="block text-xs font-black text-slate-500 uppercase tracking-[0.2em] mb-4">Job Title</label>
                    <input 
                      type="text"
                      className="w-full bg-black/40 border border-white/5 rounded-2xl p-4 text-sm text-indigo-100/80 mb-6 focus:ring-2 focus:ring-indigo-500/20 outline-none"
                      value={jdTitle}
                      onChange={e => setJdTitle(e.target.value)}
                      placeholder="e.g. Senior Frontend Engineer"
                    />

                    <label className="block text-xs font-black text-slate-500 uppercase tracking-[0.2em] mb-4">Job Description</label>
                    <textarea 
                      className="w-full bg-black/40 border border-white/5 rounded-2xl p-6 text-sm text-indigo-100/80 font-mono focus:ring-2 focus:ring-indigo-500/20 outline-none transition-all"
                      rows="8"
                      value={jdText}
                      onChange={e => setJdText(e.target.value)}
                      placeholder="Nội dung Job Description..."
                    />

                    <div className="mt-6 border-t border-white/5 pt-6">
                      <label className="block text-xs font-black text-slate-500 uppercase tracking-[0.2em] mb-4">Upload CV (PDF/TXT/IMG)</label>
                      <input 
                        type="file" 
                        multiple 
                        accept=".pdf,.txt,.png,.jpg,.jpeg"
                        onChange={(e) => setUploadedFiles(Array.from(e.target.files))}
                        className="block w-full text-sm text-slate-500 file:mr-4 file:py-2 file:px-4 file:rounded-full file:border-0 file:text-sm file:font-semibold file:bg-indigo-500/10 file:text-indigo-400 hover:file:bg-indigo-500/20 cursor-pointer"
                      />
                      {uploadedFiles.length > 0 && <p className="text-xs text-emerald-400 mt-2">Đã chọn {uploadedFiles.length} file.</p>}
                    </div>

                    <button 
                      onClick={handleAnalyzePipeline}
                      disabled={isAnalyzing}
                      className="w-full mt-6 bg-indigo-600 text-white py-4 rounded-2xl font-black text-sm uppercase tracking-widest shadow-[0_0_30px_rgba(79,70,229,0.3)] border border-white/10 hover:bg-indigo-500 transition-all active:scale-[0.98] disabled:opacity-50"
                    >
                      {isAnalyzing ? `${progress.text} (${progress.current}/${progress.total})` : "Sync & Run n8n AI Analysis"}
                    </button>
                  </div>
                </div>

                <div className="bg-gradient-to-br from-slate-900/60 to-indigo-950/40 p-8 rounded-[2rem] border border-indigo-500/20 h-fit">
                  <h3 className="text-sm font-black text-white mb-6 flex items-center gap-2 uppercase tracking-widest">
                    <Sparkles size={16} className="text-indigo-400" /> AI Generator
                  </h3>
                  <textarea 
                    className="w-full bg-black/40 border border-white/5 rounded-xl p-4 text-xs mb-4" 
                    placeholder="Nhập yêu cầu JD ngắn gọn (Ví dụ: Cần 1 dev ReactJS, lương 2k$)..." 
                    value={aiPrompt}
                    onChange={e => setAiPrompt(e.target.value)}
                  />
                  <button 
                    onClick={handleGenerateJD}
                    disabled={isGenerating}
                    className="w-full bg-white text-slate-950 py-3 rounded-xl font-black text-xs uppercase hover:bg-indigo-100 transition-all disabled:opacity-50"
                  >
                    {isGenerating ? "Đang viết..." : "Generate JD"}
                  </button>
                </div>
              </div>
            ) : (
              <div className="space-y-4">
                {candidates.length === 0 && <p className="text-slate-500 text-center mt-10">Chưa có ứng viên nào. Hãy upload CV ở tab Campaign Setup.</p>}
                
                {candidates.map((cand, idx) => (
                  <div 
                    key={cand.id} 
                    className={`bg-slate-900/40 border rounded-[1.5rem] transition-all duration-500 ${expandedId === cand.id ? 'border-indigo-500/40 shadow-[0_0_40px_rgba(99,102,241,0.1)]' : 'border-white/5 hover:border-indigo-500/30'}`}
                  >
                    <div 
                      onClick={() => setExpandedId(expandedId === cand.id ? null : cand.id)}
                      className="p-6 flex items-center cursor-pointer group"
                    >
                      <div className="w-2/5 flex items-center gap-4">
                        <div className="w-10 h-10 rounded-xl bg-black/40 flex items-center justify-center font-black text-xs border border-white/5 group-hover:border-indigo-500/30 transition-all text-slate-400">#{idx + 1}</div>
                        <div className="truncate">
                          <h4 className="font-black text-white text-lg group-hover:text-indigo-300 transition-colors truncate flex items-center gap-2">
                            {cand.candidate_name}
                            {cand.status === 'Shortlisted' && <CheckCircle2 size={16} className="text-emerald-400 drop-shadow-[0_0_5px_rgba(52,211,153,0.8)]" />}
                            {cand.status === 'Rejected' && <XCircle size={16} className="text-rose-400 drop-shadow-[0_0_5px_rgba(251,113,133,0.8)]" />}
                          </h4>
                          <p className="text-[10px] text-slate-500 font-bold uppercase tracking-wider truncate">{cand.candidate_email}</p>
                        </div>
                      </div>
                      <div className="w-2/5 px-10">
                        <div className="flex justify-between text-[10px] font-black uppercase mb-2">
                          <span className="text-slate-500">Alignment</span>
                          <span className="text-emerald-400">{Math.round(cand.match_score * 100)}%</span>
                        </div>
                        <div className="h-1.5 w-full bg-black/40 rounded-full border border-white/5 overflow-hidden">
                          <div className="h-full bg-emerald-400 shadow-[0_0_15px_rgba(16,185,129,0.8)]" style={{width: `${cand.match_score * 100}%`}} />
                        </div>
                      </div>
                      <div className="w-1/5 flex justify-end">
                        <span className="px-4 py-1.5 rounded-full text-[10px] font-black bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 uppercase tracking-widest">{cand.match_level}</span>
                      </div>
                    </div>
                    
                    {expandedId === cand.id && (
                      <div className="p-8 border-t border-white/5 bg-black/20 animate-in slide-in-from-top-4 duration-500">
                         <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-6">
                            <div className="text-xs text-slate-400"><span className="font-bold text-slate-300">Phone:</span> {cand.candidate_phone}</div>
                            <div className="text-xs text-slate-400"><span className="font-bold text-slate-300">Social:</span> {cand.candidate_social_link}</div>
                         </div>
                         
                         <div className="bg-slate-900 border border-indigo-500/20 p-8 rounded-2xl text-slate-300 text-sm leading-relaxed whitespace-pre-line shadow-2xl">
                            <div className="flex items-center gap-2 text-indigo-400 font-black uppercase text-xs mb-6 tracking-[0.2em] border-b border-white/5 pb-4">
                               <Sparkles size={16}/> AI Core Intelligence
                            </div>
                            {cand.short_summary}
                         </div>

                         {/* ACTION PANEL & CHAT AI */}
                         <div className="grid grid-cols-1 lg:grid-cols-4 gap-6 mt-6">
                            {/* Cột trái (Chiếm 3/4): Hỏi đáp AI */}
                            <div className="col-span-3 space-y-6">
                               <div className="bg-slate-900/60 p-6 rounded-2xl border border-cyan-500/20 shadow-[0_0_20px_rgba(6,182,212,0.05)]">
                                  <h5 className="font-bold text-cyan-100 flex items-center gap-2 mb-4 text-sm drop-shadow-md tracking-wider">
                                     <MessageSquare size={16} className="text-cyan-400" /> HỎI ĐÁP VỚI CV (N8N CHAT)
                                  </h5>
                                  <div className="flex gap-3">
                                     <input 
                                        type="text" 
                                        value={chatInputs[cand.id] || ''}
                                        onChange={(e) => setChatInputs({...chatInputs, [cand.id]: e.target.value})}
                                        onKeyDown={(e) => { if(e.key === 'Enter') handleChatWithCV(cand.id, cand.cv_parsed_text); }}
                                        placeholder="VD: Ứng viên này đã có kinh nghiệm ReactJS chưa?" 
                                        className="flex-1 px-5 py-3.5 rounded-xl border border-white/5 focus:border-cyan-500/50 outline-none text-sm bg-black/40 text-white shadow-inner transition-all"
                                     />
                                     <button 
                                        onClick={() => handleChatWithCV(cand.id, cand.cv_parsed_text)}
                                        disabled={isChatting[cand.id] || !chatInputs[cand.id]}
                                        className="bg-cyan-600 hover:bg-cyan-500 text-white px-6 rounded-xl flex items-center justify-center transition-all disabled:opacity-50 border border-cyan-400/50"
                                     >
                                        {isChatting[cand.id] ? <Loader2 size={18} className="animate-spin" /> : <Send size={18} />}
                                     </button>
                                  </div>
                                  
                                  {aiChatLogs[cand.id] && (
                                     <div className="mt-5 p-5 bg-cyan-950/30 text-cyan-100 rounded-xl text-sm border border-cyan-500/30 flex items-start gap-3 animate-in fade-in">
                                        <Sparkles size={18} className="mt-0.5 flex-shrink-0 text-cyan-400" />
                                        <p className="leading-relaxed whitespace-pre-line">{aiChatLogs[cand.id]}</p>
                                     </div>
                                  )}
                               </div>
                            </div>

                            {/* Cột phải (Chiếm 1/4): Quyết định & Email */}
                            <div className="col-span-1 space-y-4">
                               <div className="bg-slate-900/60 p-5 rounded-2xl border border-emerald-500/30 shadow-[0_0_20px_rgba(16,185,129,0.1)] relative overflow-hidden">
                                  <div className="absolute top-0 left-0 w-1 h-full bg-emerald-500 shadow-[0_0_15px_rgba(16,185,129,1)]"></div>
                                  <div className="text-sm font-black tracking-wider text-emerald-400 mb-2 flex items-center gap-1.5">
                                     <CheckCircle2 size={16}/> DUYỆT & GỬI MAIL
                                  </div>
                                  <p className="text-[11px] text-slate-400 mb-4 font-medium">Kích hoạt luồng n8n tự động gửi thư mời phỏng vấn.</p>
                                  <input 
                                     type="text" 
                                     value={interviewTimes[cand.id] || ''}
                                     onChange={(e) => setInterviewTimes({...interviewTimes, [cand.id]: e.target.value})}
                                     placeholder="VD: 14:00 Thứ 6, 20/10" 
                                     className="w-full mb-3 px-4 py-2.5 border border-white/5 rounded-lg text-xs outline-none focus:border-emerald-500/50 bg-black/40 text-white"
                                  />
                                  <button 
                                     onClick={() => handleSendMail(cand, 'approve')}
                                     className="w-full bg-emerald-600 hover:bg-emerald-500 text-white py-2.5 rounded-lg text-xs font-black transition-all border border-emerald-400/50 active:scale-95 tracking-widest uppercase"
                                  >
                                     Mời Phỏng Vấn
                                  </button>
                               </div>

                               <div className="bg-slate-900/60 p-5 rounded-2xl border border-rose-500/30 shadow-[0_0_20px_rgba(244,63,94,0.1)] relative overflow-hidden">
                                  <div className="absolute top-0 left-0 w-1 h-full bg-rose-500 shadow-[0_0_15px_rgba(244,63,94,1)]"></div>
                                  <div className="text-sm font-black tracking-wider text-rose-400 mb-2 flex items-center gap-1.5">
                                     <XCircle size={16}/> TỪ CHỐI
                                  </div>
                                  <p className="text-[11px] text-slate-400 mb-4 font-medium">Kích hoạt luồng n8n tự động gửi thư cảm ơn lịch sự.</p>
                                  <button 
                                     onClick={() => handleSendMail(cand, 'reject')}
                                     className="w-full bg-black/40 border border-rose-500/50 text-rose-400 hover:bg-rose-950/50 hover:text-rose-300 py-2.5 rounded-lg text-xs font-black transition-all active:scale-95 tracking-widest uppercase"
                                  >
                                     Gửi Thư Cảm Ơn
                                  </button>
                               </div>
                            </div>
                         </div>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </main>
    </div>
  );
}