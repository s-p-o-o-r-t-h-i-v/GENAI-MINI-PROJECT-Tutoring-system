import { useState, useRef, useEffect } from "react"

const API = "http://localhost:8000"

const SUBJECT_ICONS = {
  cloud_computing: "☁️",
  OOAD: "🌐",
  dbms: "🗄️"
}

const SUBJECT_MCQ_HINTS = {
  cloud_computing: '"IaaS vs PaaS", "virtualization", "cloud deployment models"',
  computer_networks: '"class diagram", "java", "patterns"',
  dbms: '"normalization", "SQL joins", "ER diagram"'
}

export default function App() {
  const [screen, setScreen] = useState("login")
  const [user, setUser] = useState(null)
  const [authError, setAuthError] = useState("")
  const [authLoading, setAuthLoading] = useState(false)
  const [loginForm, setLoginForm] = useState({ username: "", password: "" })
  const [regForm, setRegForm] = useState({ username: "", email: "", password: "", confirm: "" })

  const [selectedSubject, setSelectedSubject] = useState(null)
  const [subjects, setSubjects] = useState([])
  const [tab, setTab] = useState("chat")

  const [currentMessages, setCurrentMessages] = useState([])
  const [pastSessions, setPastSessions] = useState([])
  const [openSession, setOpenSession] = useState(null)
  const [showPastChats, setShowPastChats] = useState(false)

  const [input, setInput] = useState("")
  const [loading, setLoading] = useState(false)
  const [historyLoading, setHistoryLoading] = useState(false)
  const [lang, setLang] = useState("en")
  const bottomRef = useRef(null)

  // Track which messages have had feedback submitted or simplification requested
  const [feedbackState, setFeedbackState] = useState({}) // { msgIndex: "got_it" | "simplifying" | "simplified" | "confused" }
  const [simplifyLoading, setSimplifyLoading] = useState({}) // { msgIndex: bool }

  const [mcqTopic, setMcqTopic] = useState("")
  const [mcq, setMcq] = useState(null)
  const [mcqLoading, setMcqLoading] = useState(false)
  const [selected, setSelected] = useState(null)
  const [result, setResult] = useState(null)
  const [score, setScore] = useState({ total: 0, correct: 0, percentage: 0 })
  const [difficulty, setDifficulty] = useState("medium")
  const [mcqHistory, setMcqHistory] = useState([])
  const [showMcqHistory, setShowMcqHistory] = useState(false)

  const [uploading, setUploading] = useState(false)
  const [indexing, setIndexing] = useState(null)
  const [uploadMsg, setUploadMsg] = useState("")
  const [chatCounts, setChatCounts] = useState({})

  useEffect(() => {
    const saved = localStorage.getItem("tutor_user")
    if (saved) { setUser(JSON.parse(saved)); setScreen("home") }
  }, [])

  useEffect(() => {
    if (screen === "home") fetchSubjects()
  }, [screen])

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" })
  }, [currentMessages])

  const fetchSubjects = async () => {
    try {
      const res = await fetch(`${API}/subjects`)
      setSubjects(await res.json())
    } catch {}
  }

  const fetchScore = async (studentId) => {
    try {
      const res = await fetch(`${API}/score/${studentId}`)
      const data = await res.json()
      setScore(data.summary)
      setDifficulty(data.current_difficulty)
    } catch {}
  }

  const loadChatHistory = async (studentId, subject) => {
    setHistoryLoading(true)
    try {
      const res = await fetch(`${API}/history/chat/${studentId}/${subject.id}`)
      const data = await res.json()
      const history = data.history || []
      setChatCounts(prev => ({ ...prev, [subject.id]: history.length }))

      const sessions = []
      let current = []
      for (const m of history) {
        if (m.role === "system" && m.text === "SESSION_BREAK") {
          if (current.length > 0) { sessions.push(current); current = [] }
        } else {
          current.push({ role: m.role, text: m.text, isHistory: true })
        }
      }
      const activeMsgs = current.length > 0 ? current : []
      const archivedSessions = sessions.map((s, i) => ({
        label: `Session ${i + 1}`,
        messages: s
      }))

      setPastSessions(archivedSessions)
      setOpenSession(null)
      setShowPastChats(false)

      if (activeMsgs.length > 0) {
        setCurrentMessages([
          { role: "bot", text: `👋 Welcome back, ${studentId}! Here's your previous conversation for ${subject.name}. Continue asking below.`, isWelcome: true },
          ...activeMsgs
        ])
      } else {
        setCurrentMessages([{
          role: "bot",
          text: `Hi ${studentId}! I'm your AI Tutor for ${subject.name}. Ask me anything! 📚`,
          isWelcome: true
        }])
      }
    } catch {
      setCurrentMessages([{
        role: "bot",
        text: `Hi ${studentId}! I'm your AI Tutor for ${subject.name}. Ask me anything! 📚`,
        isWelcome: true
      }])
      setPastSessions([])
    } finally {
      setHistoryLoading(false)
    }
  }

  const loadMcqHistory = async (studentId, subjectId) => {
    try {
      const res = await fetch(`${API}/history/mcq/${studentId}/${subjectId}`)
      const data = await res.json()
      setMcqHistory(data.history || [])
    } catch {}
  }

  const handleLogin = async () => {
    setAuthError("")
    if (!loginForm.username || !loginForm.password) { setAuthError("Please fill in all fields"); return }
    setAuthLoading(true)
    try {
      const res = await fetch(`${API}/auth/login`, {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify(loginForm)
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.detail)
      localStorage.setItem("tutor_user", JSON.stringify(data))
      setUser(data); setScreen("home")
    } catch (e) { setAuthError(e.message) }
    finally { setAuthLoading(false) }
  }

  const handleRegister = async () => {
    setAuthError("")
    if (!regForm.username || !regForm.email || !regForm.password || !regForm.confirm) { setAuthError("Please fill in all fields"); return }
    if (regForm.password !== regForm.confirm) { setAuthError("Passwords do not match"); return }
    if (regForm.password.length < 6) { setAuthError("Password must be at least 6 characters"); return }
    setAuthLoading(true)
    try {
      const res = await fetch(`${API}/auth/register`, {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ username: regForm.username, email: regForm.email, password: regForm.password })
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.detail)
      localStorage.setItem("tutor_user", JSON.stringify(data))
      setUser(data); setScreen("home")
    } catch (e) { setAuthError(e.message) }
    finally { setAuthLoading(false) }
  }

  const handleLogout = () => {
    localStorage.removeItem("tutor_user")
    setUser(null); setScreen("login"); setSelectedSubject(null)
    setCurrentMessages([]); setPastSessions([]); setChatCounts({})
  }

  const handleSelectSubject = async (subject) => {
    setSelectedSubject(subject)
    setTab("chat"); setScreen("app")
    setMcq(null); setSelected(null); setResult(null)
    setShowMcqHistory(false)
    setFeedbackState({})
    setSimplifyLoading({})
    const studentId = user?.username || "default"
    await Promise.all([
      loadChatHistory(studentId, subject),
      loadMcqHistory(studentId, subject.id),
      fetchScore(studentId)
    ])
  }

  const handleNewChat = async () => {
    if (!selectedSubject) return
    const studentId = user?.username || "default"

    const realMsgs = currentMessages.filter(m => !m.isWelcome)
    if (realMsgs.length > 0) {
      try {
        await fetch(`${API}/history/new_session`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ student_id: studentId, subject: selectedSubject.id })
        })
      } catch {}
      const sessionLabel = `Session ${pastSessions.length + 1}`
      setPastSessions(prev => [...prev, { label: sessionLabel, messages: realMsgs }])
    }

    setCurrentMessages([{
      role: "bot",
      text: `✏️ New chat started! Hi ${studentId}, ask me anything about ${selectedSubject.name}. 📚`,
      isWelcome: true
    }])
    setShowPastChats(false)
    setOpenSession(null)
    setFeedbackState({})
    setSimplifyLoading({})
  }

  const handleContinueSession = async (sessionIndex) => {
    if (!selectedSubject) return
    const session = pastSessions[sessionIndex]
    if (!session) return
    const studentId = user?.username || "default"

    const realCurrentMsgs = currentMessages.filter(m => !m.isWelcome)
    if (realCurrentMsgs.length > 0) {
      try {
        await fetch(`${API}/history/new_session`, {
          method: "POST", headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ student_id: studentId, subject: selectedSubject.id })
        })
      } catch {}
    }

    try {
      await fetch(`${API}/history/restore_session`, {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          student_id: studentId,
          subject: selectedSubject.id,
          messages: session.messages.map(m => ({ role: m.role, text: m.text }))
        })
      })
    } catch {}

    const restoredMsgs = session.messages.map(m => ({ ...m, isHistory: true }))
    setCurrentMessages([
      { role: "bot", text: `🔄 Resumed ${session.label}! You can continue this conversation below.`, isWelcome: true },
      ...restoredMsgs
    ])
    setPastSessions(prev => prev.filter((_, i) => i !== sessionIndex))
    setOpenSession(null)
    setShowPastChats(false)
    setFeedbackState({})
    setSimplifyLoading({})
  }

  const handleUpload = async (subjectId, file) => {
    setUploading(true); setUploadMsg("")
    try {
      const form = new FormData(); form.append("file", file)
      const res = await fetch(`${API}/upload/${subjectId}`, { method: "POST", body: form })
      if (!res.ok) throw new Error("Upload failed")
      const data = await res.json()
      setUploadMsg(`✅ Uploaded: ${data.filename}`); fetchSubjects()
    } catch (e) { setUploadMsg(`❌ ${e.message}`) }
    finally { setUploading(false) }
  }

  const handleIndex = async (subjectId) => {
    setIndexing(subjectId); setUploadMsg("")
    try {
      const res = await fetch(`${API}/index/${subjectId}`, { method: "POST" })
      const data = await res.json()
      setUploadMsg(`✅ ${data.message}`); fetchSubjects()
    } catch (e) { setUploadMsg(`❌ ${e.message}`) }
    finally { setIndexing(null) }
  }

  const handleDelete = async (subjectId, filename) => {
    if (!confirm(`Delete "${filename}"?`)) return
    try {
      const res = await fetch(`${API}/delete/${subjectId}/${encodeURIComponent(filename)}`, { method: "DELETE" })
      if (!res.ok) throw new Error("Delete failed")
      setUploadMsg(`🗑️ Deleted: ${filename}`); fetchSubjects()
    } catch (e) { setUploadMsg(`❌ ${e.message}`) }
  }

  const sendMessage = async () => {
    if (!input.trim() || loading) return
    const question = input.trim()
    setInput("")
    setCurrentMessages(prev => [...prev, { role: "user", text: question }])
    setLoading(true)
    try {
      const res = await fetch(`${API}/ask`, {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ question, student_id: user?.username || "default", target_lang: lang, subject: selectedSubject.id })
      })
      if (!res.ok) { const e = await res.json(); throw new Error(e.detail) }
      const data = await res.json()
      setCurrentMessages(prev => [...prev, {
        role: "bot", text: data.answer,
        sources: data.sources, validation: data.validation
      }])
      setDifficulty(data.difficulty)
      setChatCounts(prev => ({ ...prev, [selectedSubject.id]: (prev[selectedSubject.id] || 0) + 2 }))
    } catch (err) {
      setCurrentMessages(prev => [...prev, { role: "bot", text: `Error: ${err.message}`, isError: true }])
    } finally { setLoading(false) }
  }

  const sendFeedback = async (correct) => {
    try {
      await fetch(`${API}/feedback`, {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ student_id: user?.username || "default", correct })
      })
      fetchScore(user?.username || "default")
    } catch {}
  }

  // ── NEW: Request a simpler explanation for a specific bot message ──
  const handleStillConfused = async (msgIndex) => {
    const botMsg = currentMessages[msgIndex]
    if (!botMsg) return

    // Find the user question that preceded this bot message
    let userQuestion = ""
    for (let i = msgIndex - 1; i >= 0; i--) {
      if (currentMessages[i].role === "user") {
        userQuestion = currentMessages[i].text
        break
      }
    }
    if (!userQuestion) return

    setSimplifyLoading(prev => ({ ...prev, [msgIndex]: true }))
    setFeedbackState(prev => ({ ...prev, [msgIndex]: "simplifying" }))

    try {
      const simplifyQuestion = `Please explain this in a much simpler way, using very basic language and a short real-life example. The original question was: "${userQuestion}"`
      const res = await fetch(`${API}/ask`, {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          question: simplifyQuestion,
          student_id: user?.username || "default",
          target_lang: lang,
          subject: selectedSubject.id
        })
      })
      if (!res.ok) { const e = await res.json(); throw new Error(e.detail) }
      const data = await res.json()

      // Insert simplified answer right after the original bot message
      setCurrentMessages(prev => {
        const updated = [...prev]
        updated.splice(msgIndex + 1, 0, {
          role: "bot",
          text: `🔁 Simpler explanation:\n\n${data.answer}`,
          isSimplified: true,
          validation: data.validation
        })
        return updated
      })
      setFeedbackState(prev => ({ ...prev, [msgIndex]: "simplified" }))
    } catch (err) {
      setCurrentMessages(prev => {
        const updated = [...prev]
        updated.splice(msgIndex + 1, 0, {
          role: "bot",
          text: `❌ Couldn't simplify: ${err.message}`,
          isError: true
        })
        return updated
      })
      setFeedbackState(prev => ({ ...prev, [msgIndex]: null }))
    } finally {
      setSimplifyLoading(prev => ({ ...prev, [msgIndex]: false }))
    }
  }

  // ── NEW: Handle "Got it" with a celebratory inline message ──
  const handleGotIt = async (msgIndex) => {
    setFeedbackState(prev => ({ ...prev, [msgIndex]: "got_it" }))
    await sendFeedback(true)
  }

  const dc = { easy: "#22c55e", medium: "#f59e0b", hard: "#ef4444" }
  const db = { easy: "#dcfce7", medium: "#fef9c3", hard: "#fee2e2" }

  const inputStyle = {
    width: "100%", padding: "11px 14px", borderRadius: 10,
    border: "1px solid #d1d5db", fontSize: 15, outline: "none",
    boxSizing: "border-box", marginBottom: 12
  }
  const btnStyle = (color = "#4f46e5") => ({
    width: "100%", padding: "12px", borderRadius: 10, border: "none",
    background: color, color: "#fff", fontSize: 15, fontWeight: 600, cursor: "pointer"
  })

  // ── Reusable message bubble renderer ──
  const renderMessages = (msgs, allowFeedback = false, baseIndex = 0) => msgs.map((m, i) => {
    const globalIndex = baseIndex + i
    const fb = feedbackState[globalIndex]
    const isSimplifying = simplifyLoading[globalIndex]

    return (
      <div key={i}>
        <div style={{ display: "flex", justifyContent: m.role === "user" ? "flex-end" : "flex-start", marginBottom: 12 }}>
          {m.role === "bot" && (
            <div style={{ width: 32, height: 32, borderRadius: "50%", background: m.isSimplified ? "#059669" : "#4f46e5", display: "flex", alignItems: "center", justifyContent: "center", fontSize: 15, marginRight: 8, flexShrink: 0, marginTop: 2 }}>
              {m.isSimplified ? "🔁" : "🎓"}
            </div>
          )}
          <div style={{
            maxWidth: "75%", padding: "10px 14px", borderRadius: 16,
            background: m.role === "user" ? "#4f46e5" : m.isError ? "#fee2e2" : m.isHistory ? "#f0f4ff" : m.isSimplified ? "#f0fdf4" : "#fff",
            color: m.role === "user" ? "#fff" : m.isError ? "#991b1b" : "#111",
            boxShadow: "0 1px 4px rgba(0,0,0,0.08)", fontSize: 15, lineHeight: 1.6, whiteSpace: "pre-wrap",
            opacity: m.isHistory ? 0.85 : 1,
            borderLeft: m.isHistory ? "3px solid #c7d2fe" : m.isSimplified ? "3px solid #34d399" : "none"
          }}>
            {m.text}
            {m.role === "bot" && m.validation && (
              <div style={{ marginTop: 8, paddingTop: 8, borderTop: "1px solid #f0f0f0", display: "flex", alignItems: "center", gap: 6, flexWrap: "wrap" }}>
                <span style={{ fontSize: 11, padding: "2px 8px", borderRadius: 20, fontWeight: 600, background: m.validation.verdict === "APPROVED" ? "#dcfce7" : "#fef9c3", color: m.validation.verdict === "APPROVED" ? "#166534" : "#854d0e" }}>
                  {m.validation.verdict === "APPROVED" ? "✅ Verified" : "✏️ Improved"}
                </span>
                <span style={{ fontSize: 11, color: "#aaa" }} title="How confident the validator AI is that this answer is accurate based on your study material">
                  Confidence: {Math.round((m.validation.confidence || 0) * 100)}%
                  <span style={{ marginLeft: 4, cursor: "help", color: "#c7d2fe" }}>ⓘ</span>
                </span>
                {m.validation.was_revised && <span style={{ fontSize: 11, color: "#f59e0b" }}>⚠️ Improved by validator</span>}
              </div>
            )}

            {/* ── Feedback buttons: only for live non-welcome non-history non-simplified bot messages ── */}
            {allowFeedback && m.role === "bot" && !m.isError && !m.isHistory && !m.isWelcome && !m.isSimplified && i > 0 && (
              <div style={{ marginTop: 10 }}>
                {/* "Got it" success state */}
                {fb === "got_it" && (
                  <div style={{ display: "flex", alignItems: "center", gap: 8, padding: "8px 12px", background: "linear-gradient(135deg, #dcfce7, #d1fae5)", borderRadius: 10, border: "1px solid #86efac" }}>
                    <span style={{ fontSize: 18 }}>🎉</span>
                    <span style={{ fontSize: 13, fontWeight: 700, color: "#166534" }}>Great! Keep it up! You're doing awesome 🚀</span>
                  </div>
                )}

                {/* Simplified state */}
                {(fb === "simplified") && (
                  <div style={{ display: "flex", alignItems: "center", gap: 6, padding: "6px 10px", background: "#f0fdf4", borderRadius: 8, border: "1px solid #86efac" }}>
                    <span style={{ fontSize: 12, color: "#166534" }}>✅ Simpler explanation added below</span>
                  </div>
                )}

                {/* Simplifying spinner */}
                {fb === "simplifying" && (
                  <div style={{ display: "flex", alignItems: "center", gap: 6, padding: "6px 10px", background: "#f0fdf4", borderRadius: 8 }}>
                    <span style={{ fontSize: 12, color: "#059669" }}>⏳ Generating simpler explanation...</span>
                  </div>
                )}

                {/* Default: show both buttons */}
                {!fb && (
                  <>
                    <p style={{ fontSize: 12, color: "#888", margin: "8px 0 6px" }}>Was this helpful?</p>
                    <div style={{ display: "flex", gap: 8 }}>
                      <button
                        onClick={() => handleGotIt(globalIndex)}
                        style={{ fontSize: 12, padding: "5px 12px", cursor: "pointer", borderRadius: 8, border: "1px solid #86efac", background: "#f0fdf4", color: "#166534", fontWeight: 600, transition: "all 0.15s" }}
                      >
                        👍 Got it!
                      </button>
                      <button
                        onClick={() => handleStillConfused(globalIndex)}
                        disabled={isSimplifying}
                        style={{ fontSize: 12, padding: "5px 12px", cursor: isSimplifying ? "not-allowed" : "pointer", borderRadius: 8, border: "1px solid #fca5a5", background: "#fff7f7", color: "#991b1b", fontWeight: 600, transition: "all 0.15s", opacity: isSimplifying ? 0.6 : 1 }}
                      >
                        {isSimplifying ? "⏳ Simplifying..." : "😕 Still confused"}
                      </button>
                    </div>
                  </>
                )}
              </div>
            )}
          </div>
          {m.role === "user" && (
            <div style={{ width: 32, height: 32, borderRadius: "50%", background: "#e0e7ff", display: "flex", alignItems: "center", justifyContent: "center", fontSize: 15, marginLeft: 8, flexShrink: 0, marginTop: 2 }}>🧑</div>
          )}
        </div>
      </div>
    )
  })

  // ── LOGIN ──
  if (screen === "login") return (
    <div style={{ minHeight: "100vh", display: "flex", alignItems: "center", justifyContent: "center", padding: 24, background: "linear-gradient(135deg, #667eea 0%, #764ba2 100%)" }}>
      <div style={{ background: "#fff", borderRadius: 20, padding: 40, width: "100%", maxWidth: 400, boxShadow: "0 20px 60px rgba(0,0,0,0.2)" }}>
        <div style={{ textAlign: "center", marginBottom: 28 }}>
          <div style={{ fontSize: 48 }}>🎓</div>
          <h2 style={{ margin: "8px 0 4px", color: "#1e1b4b" }}>Welcome Back</h2>
          <p style={{ color: "#888", fontSize: 14, margin: 0 }}>Sign in to your AI Tutor</p>
        </div>
        <input placeholder="Username" value={loginForm.username} onChange={e => setLoginForm({ ...loginForm, username: e.target.value })} onKeyDown={e => e.key === "Enter" && handleLogin()} style={inputStyle} />
        <input placeholder="Password" type="password" value={loginForm.password} onChange={e => setLoginForm({ ...loginForm, password: e.target.value })} onKeyDown={e => e.key === "Enter" && handleLogin()} style={inputStyle} />
        {authError && <div style={{ background: "#fee2e2", color: "#991b1b", padding: "10px 14px", borderRadius: 8, fontSize: 13, marginBottom: 12 }}>{authError}</div>}
        <button onClick={handleLogin} disabled={authLoading} style={btnStyle()}>{authLoading ? "Signing in..." : "Sign In"}</button>
        <p style={{ textAlign: "center", marginTop: 16, fontSize: 14, color: "#666" }}>
          Don't have an account?{" "}<span onClick={() => { setScreen("register"); setAuthError("") }} style={{ color: "#4f46e5", cursor: "pointer", fontWeight: 600 }}>Register</span>
        </p>
      </div>
    </div>
  )

  // ── REGISTER ──
  if (screen === "register") return (
    <div style={{ minHeight: "100vh", display: "flex", alignItems: "center", justifyContent: "center", padding: 24, background: "linear-gradient(135deg, #667eea 0%, #764ba2 100%)" }}>
      <div style={{ background: "#fff", borderRadius: 20, padding: 40, width: "100%", maxWidth: 400, boxShadow: "0 20px 60px rgba(0,0,0,0.2)" }}>
        <div style={{ textAlign: "center", marginBottom: 28 }}>
          <div style={{ fontSize: 48 }}>🎓</div>
          <h2 style={{ margin: "8px 0 4px", color: "#1e1b4b" }}>Create Account</h2>
          <p style={{ color: "#888", fontSize: 14, margin: 0 }}>Join AI Subject Tutor</p>
        </div>
        <input placeholder="Username (min 3 chars)" value={regForm.username} onChange={e => setRegForm({ ...regForm, username: e.target.value })} style={inputStyle} />
        <input placeholder="Email address" type="email" value={regForm.email} onChange={e => setRegForm({ ...regForm, email: e.target.value })} style={inputStyle} />
        <input placeholder="Password (min 6 chars)" type="password" value={regForm.password} onChange={e => setRegForm({ ...regForm, password: e.target.value })} style={inputStyle} />
        <input placeholder="Confirm password" type="password" value={regForm.confirm} onChange={e => setRegForm({ ...regForm, confirm: e.target.value })} onKeyDown={e => e.key === "Enter" && handleRegister()} style={inputStyle} />
        {authError && <div style={{ background: "#fee2e2", color: "#991b1b", padding: "10px 14px", borderRadius: 8, fontSize: 13, marginBottom: 12 }}>{authError}</div>}
        <button onClick={handleRegister} disabled={authLoading} style={btnStyle()}>{authLoading ? "Creating account..." : "Create Account"}</button>
        <p style={{ textAlign: "center", marginTop: 16, fontSize: 14, color: "#666" }}>
          Already have an account?{" "}<span onClick={() => { setScreen("login"); setAuthError("") }} style={{ color: "#4f46e5", cursor: "pointer", fontWeight: 600 }}>Sign In</span>
        </p>
      </div>
    </div>
  )

  // ── HOME ──
  if (screen === "home") return (
    <div style={{ minHeight: "100vh", background: "linear-gradient(135deg, #667eea 0%, #764ba2 100%)", display: "flex", alignItems: "center", justifyContent: "center", padding: 24 }}>
      <div style={{ maxWidth: 860, width: "100%" }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 32 }}>
          <div style={{ background: "rgba(255,255,255,0.2)", borderRadius: 12, padding: "8px 16px", color: "#fff", fontSize: 14 }}>👋 Hello, <b>{user?.username}</b></div>
          <button onClick={handleLogout} style={{ padding: "8px 16px", borderRadius: 10, border: "none", background: "rgba(255,255,255,0.2)", color: "#fff", cursor: "pointer", fontSize: 13 }}>Logout</button>
        </div>
        <div style={{ textAlign: "center", marginBottom: 36 }}>
          <div style={{ fontSize: 60, marginBottom: 10 }}>🎓</div>
          <h1 style={{ color: "#fff", fontSize: 34, fontWeight: 700, margin: 0 }}>AI Subject Tutor</h1>
          <p style={{ color: "rgba(255,255,255,0.8)", fontSize: 15, marginTop: 8 }}>Powered by Groq + RAG • Select a subject to begin</p>
          <div style={{ display: "inline-flex", gap: 8, marginTop: 10, padding: "6px 16px", background: "rgba(255,255,255,0.15)", borderRadius: 20 }}>
            <span style={{ color: "#fff", fontSize: 12 }}>✅ Layer 1: Generate</span>
            <span style={{ color: "rgba(255,255,255,0.5)", fontSize: 12 }}>•</span>
            <span style={{ color: "#fff", fontSize: 12 }}>🔍 Layer 2: Validate</span>
          </div>
        </div>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 20, marginBottom: 20 }}>
          {subjects.map(subject => {
            const canLearn = subject.file_count > 0 && subject.indexed
            const count = chatCounts[subject.id] || 0
            return (
              <div key={subject.id} style={{ background: "#fff", borderRadius: 20, padding: 24, boxShadow: "0 8px 32px rgba(0,0,0,0.15)", transition: "transform 0.2s" }}
                onMouseEnter={e => e.currentTarget.style.transform = "translateY(-4px)"}
                onMouseLeave={e => e.currentTarget.style.transform = "translateY(0)"}>
                <div style={{ fontSize: 44, marginBottom: 10, textAlign: "center" }}>{SUBJECT_ICONS[subject.id]}</div>
                <h3 style={{ margin: "0 0 6px", fontSize: 16, textAlign: "center", color: "#1e1b4b" }}>{subject.name}</h3>
                <p style={{ margin: "0 0 10px", fontSize: 12, color: "#888", textAlign: "center" }}>
                  {subject.file_count} file(s) •{" "}
                  <span style={{ color: canLearn ? "#22c55e" : "#f59e0b", fontWeight: 600 }}>
                    {canLearn ? "✅ Ready" : subject.file_count === 0 ? "⚠️ No files" : "⚠️ Not indexed"}
                  </span>
                </p>
                {count > 0 && (
                  <div style={{ textAlign: "center", marginBottom: 10 }}>
                    <span style={{ fontSize: 11, padding: "3px 10px", borderRadius: 20, background: "#e0e7ff", color: "#4f46e5", fontWeight: 600 }}>💬 {count} messages saved</span>
                  </div>
                )}
                <label style={{ display: "block", textAlign: "center", padding: "8px", border: "2px dashed #c7d2fe", borderRadius: 10, cursor: "pointer", fontSize: 12, color: "#6366f1", marginBottom: 8, background: "#f5f3ff" }}>
                  {uploading ? "Uploading..." : "📁 Upload PDF/TXT"}
                  <input type="file" accept=".pdf,.txt" style={{ display: "none" }} onChange={e => { if (e.target.files[0]) handleUpload(subject.id, e.target.files[0]) }} />
                </label>
                <button onClick={() => handleIndex(subject.id)} disabled={indexing === subject.id || subject.file_count === 0}
                  style={{ width: "100%", padding: "8px", borderRadius: 10, border: "none", background: subject.file_count === 0 ? "#f3f4f6" : "#6366f1", color: subject.file_count === 0 ? "#aaa" : "#fff", cursor: subject.file_count === 0 ? "not-allowed" : "pointer", fontSize: 12, fontWeight: 600, marginBottom: 10 }}>
                  {indexing === subject.id ? "Indexing..." : "⚡ Index Files"}
                </button>
                {subject.files.length > 0 && (
                  <div style={{ marginBottom: 10 }}>
                    {subject.files.map(f => (
                      <div key={f} style={{ display: "flex", alignItems: "center", justifyContent: "space-between", fontSize: 11, color: "#555", padding: "4px 8px", background: "#f9fafb", borderRadius: 6, marginBottom: 3 }}>
                        <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", flex: 1 }}>📄 {f}</span>
                        <button onClick={() => handleDelete(subject.id, f)} style={{ marginLeft: 6, background: "none", border: "none", color: "#ef4444", cursor: "pointer", fontSize: 14, padding: "0 2px" }}>🗑️</button>
                      </div>
                    ))}
                  </div>
                )}
                <button onClick={() => canLearn && handleSelectSubject(subject)} disabled={!canLearn}
                  style={{ width: "100%", padding: "10px", borderRadius: 12, border: "none", background: canLearn ? "linear-gradient(135deg, #667eea, #764ba2)" : "#e5e7eb", color: canLearn ? "#fff" : "#999", cursor: canLearn ? "pointer" : "not-allowed", fontSize: 14, fontWeight: 700 }}>
                  {subject.file_count === 0 ? "Upload a PDF first" : !subject.indexed ? "Index files first" : count > 0 ? "Continue Learning →" : "Start Learning →"}
                </button>
              </div>
            )
          })}
        </div>
        {uploadMsg && <div style={{ textAlign: "center", padding: "10px 20px", background: "rgba(255,255,255,0.2)", borderRadius: 10, color: "#fff", fontSize: 14 }}>{uploadMsg}</div>}
      </div>
    </div>
  )

  // ── APP SCREEN ──
  return (
    <div style={{ maxWidth: 760, margin: "0 auto", padding: "16px", fontFamily: "'Segoe UI', sans-serif", minHeight: "100vh", display: "flex", flexDirection: "column" }}>

      {/* Header */}
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 12 }}>
        <button onClick={() => setScreen("home")} style={{ padding: "6px 14px", borderRadius: 8, border: "1px solid #e5e7eb", background: "#fff", cursor: "pointer", fontSize: 13 }}>← Home</button>
        <div style={{ textAlign: "center" }}>
          <h2 style={{ margin: 0, fontSize: 20 }}>{SUBJECT_ICONS[selectedSubject?.id]} {selectedSubject?.name}</h2>
          <p style={{ margin: 0, fontSize: 11, color: "#888" }}>RAG • RL Difficulty • Multilingual • Dual Validation</p>
        </div>
        <div style={{ display: "flex", flexDirection: "column", alignItems: "flex-end", gap: 2 }}>
          <span style={{ fontSize: 12, color: "#555", fontWeight: 600 }}>👤 {user?.username}</span>
          <span onClick={handleLogout} style={{ fontSize: 11, color: "#ef4444", cursor: "pointer" }}>Logout</span>
        </div>
      </div>

      {/* Score bar */}
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", background: "#f9fafb", border: "1px solid #e5e7eb", borderRadius: 10, padding: "8px 16px", marginBottom: 12, fontSize: 13 }}>
        <span>📊 <b>{score.correct}/{score.total}</b> ({score.percentage}%)</span>
        <span style={{ padding: "3px 10px", borderRadius: 20, fontWeight: 600, fontSize: 12, background: db[difficulty] || "#f3f4f6", color: dc[difficulty] || "#888" }}>{(difficulty || "medium").toUpperCase()}</span>
      </div>

      {/* Tabs */}
      <div style={{ display: "flex", gap: 4, marginBottom: 12 }}>
        {["chat", "mcq"].map(t => (
          <button key={t} onClick={() => { setTab(t); setShowMcqHistory(false) }} style={{ flex: 1, padding: "10px", borderRadius: 10, border: "none", background: tab === t ? "#4f46e5" : "#f3f4f6", color: tab === t ? "#fff" : "#555", cursor: "pointer", fontWeight: 600, fontSize: 14 }}>
            {t === "chat" ? "💬 Ask Tutor" : "🧠 MCQ Quiz"}
          </button>
        ))}
      </div>

      {/* ── CHAT TAB ── */}
      {tab === "chat" && (
        <>
          {/* Toolbar */}
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 8 }}>
            <div>
              <label style={{ fontSize: 13, color: "#555" }}>Reply in: </label>
              <select value={lang} onChange={e => setLang(e.target.value)} style={{ fontSize: 13, padding: "3px 8px", borderRadius: 6, border: "1px solid #ccc" }}>
                <option value="en">English</option>
                <option value="hi">Hindi</option>
                <option value="kn">Kannada</option>
              </select>
            </div>
            <button onClick={handleNewChat} style={{ padding: "6px 14px", borderRadius: 8, border: "1px solid #4f46e5", background: "#fff", cursor: "pointer", fontSize: 13, color: "#4f46e5", fontWeight: 600 }}>
              ✏️ New Chat
            </button>
          </div>

          {/* Past Sessions */}
          {pastSessions.length > 0 && (
            <div style={{ marginBottom: 10 }}>
              <button onClick={() => setShowPastChats(v => !v)} style={{ width: "100%", padding: "8px 14px", borderRadius: 10, border: "1px solid #e5e7eb", background: showPastChats ? "#f3f4f6" : "#fff", cursor: "pointer", fontSize: 13, color: "#555", fontWeight: 600, textAlign: "left", display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                <span>🗂️ Past Chats ({pastSessions.length} session{pastSessions.length > 1 ? "s" : ""})</span>
                <span>{showPastChats ? "▲ Hide" : "▼ Show"}</span>
              </button>

              {showPastChats && (
                <div style={{ border: "1px solid #e5e7eb", borderRadius: 12, padding: 12, background: "#f9fafb", marginTop: 6 }}>
                  {pastSessions.map((session, si) => (
                    <div key={si} style={{ marginBottom: 8 }}>
                      <button onClick={() => setOpenSession(openSession === si ? null : si)}
                        style={{ width: "100%", padding: "8px 12px", borderRadius: 8, border: "1px solid #e0e7ff", background: openSession === si ? "#e0e7ff" : "#fff", cursor: "pointer", fontSize: 13, color: "#4f46e5", fontWeight: 600, textAlign: "left", display: "flex", justifyContent: "space-between" }}>
                        <span>💬 {session.label} <span style={{ color: "#aaa", fontWeight: 400 }}>({session.messages.filter(m => m.role === "user").length} questions)</span></span>
                        <span>{openSession === si ? "▲" : "▼"}</span>
                      </button>

                      {openSession === si && (
                        <div style={{ padding: "10px 6px 4px" }}>
                          <div style={{ marginBottom: 10, padding: "10px 12px", background: "linear-gradient(135deg, #e0e7ff, #f5f3ff)", borderRadius: 10, border: "1px solid #c7d2fe", display: "flex", alignItems: "center", justifyContent: "space-between" }}>
                            <span style={{ fontSize: 13, color: "#4338ca", fontWeight: 600 }}>
                              💬 {session.messages.filter(m => m.role === "user").length} questions in this session
                            </span>
                            <button
                              onClick={() => handleContinueSession(si)}
                              style={{ padding: "6px 16px", borderRadius: 8, border: "none", background: "#4f46e5", color: "#fff", cursor: "pointer", fontSize: 13, fontWeight: 700, display: "flex", alignItems: "center", gap: 6 }}>
                              ▶ Continue this chat
                            </button>
                          </div>
                          <div style={{ maxHeight: 280, overflowY: "auto" }}>
                            {renderMessages(session.messages, false, 0)}
                          </div>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Current Session Chat Area */}
          <div style={{ flex: 1, border: "1px solid #ddd", borderRadius: 14, padding: 16, overflowY: "auto", background: "#f7f7f8", marginBottom: 12, minHeight: 340 }}>
            {historyLoading ? (
              <div style={{ textAlign: "center", padding: 40, color: "#888", fontSize: 14 }}>⏳ Loading your conversation history...</div>
            ) : (
              <>
                {currentMessages.some(m => m.isHistory) && (
                  <div style={{ textAlign: "center", margin: "4px 0 10px", fontSize: 11, color: "#aaa" }}>── Previous conversation ──</div>
                )}
                {renderMessages(currentMessages, true, 0)}
                {currentMessages.some(m => m.isHistory) && currentMessages.some(m => !m.isHistory && !m.isWelcome) && (
                  <div style={{ textAlign: "center", margin: "8px 0", fontSize: 11, color: "#4f46e5", fontWeight: 600 }}>── New messages ──</div>
                )}
              </>
            )}
            {loading && (
              <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                <div style={{ width: 32, height: 32, borderRadius: "50%", background: "#4f46e5", display: "flex", alignItems: "center", justifyContent: "center", fontSize: 15 }}>🎓</div>
                <div style={{ fontSize: 14, fontStyle: "italic", color: "#888" }}>Generating & validating answer...</div>
              </div>
            )}
            <div ref={bottomRef} />
          </div>

          {/* Input */}
          <div style={{ display: "flex", gap: 8 }}>
            <input value={input} onChange={e => setInput(e.target.value)} onKeyDown={e => e.key === "Enter" && sendMessage()}
              placeholder={`Ask about ${selectedSubject?.name}...`} disabled={loading}
              style={{ flex: 1, padding: "12px 16px", borderRadius: 12, border: "1px solid #d1d5db", fontSize: 15, outline: "none", background: loading ? "#f9f9f9" : "#fff" }} />
            <button onClick={sendMessage} disabled={loading} style={{ padding: "12px 24px", background: loading ? "#a5b4fc" : "#4f46e5", color: "#fff", border: "none", borderRadius: 12, cursor: loading ? "not-allowed" : "pointer", fontSize: 15, fontWeight: 500 }}>
              {loading ? "..." : "Send"}
            </button>
          </div>
        </>
      )}

      {/* ── MCQ TAB ── */}
      {tab === "mcq" && (
        <div style={{ flex: 1 }}>
          <div style={{ display: "flex", gap: 8, marginBottom: 12 }}>
            <input value={mcqTopic} onChange={e => setMcqTopic(e.target.value)} onKeyDown={e => e.key === "Enter" && generateMCQ()}
              placeholder={`Topic from ${selectedSubject?.name}...`}
              style={{ flex: 1, padding: "12px 16px", borderRadius: 12, border: "1px solid #d1d5db", fontSize: 15, outline: "none" }} />
            <button onClick={generateMCQ} disabled={mcqLoading} style={{ padding: "12px 20px", background: mcqLoading ? "#a5b4fc" : "#4f46e5", color: "#fff", border: "none", borderRadius: 12, cursor: mcqLoading ? "not-allowed" : "pointer", fontSize: 15, fontWeight: 500 }}>
              {mcqLoading ? "..." : "Generate"}
            </button>
          </div>

          {mcqHistory.length > 0 && (
            <button onClick={() => setShowMcqHistory(v => !v)} style={{ width: "100%", padding: "8px", borderRadius: 10, border: "1px solid #e5e7eb", background: showMcqHistory ? "#f3f4f6" : "#fff", cursor: "pointer", fontSize: 13, color: "#555", marginBottom: 12, fontWeight: 600 }}>
              {showMcqHistory ? "▲ Hide" : "▼ Show"} MCQ History ({mcqHistory.length} attempted • {mcqHistory.filter(h => h.correct).length} correct)
            </button>
          )}

          {showMcqHistory && (
            <div style={{ border: "1px solid #e5e7eb", borderRadius: 14, padding: 16, background: "#f9fafb", marginBottom: 16, maxHeight: 340, overflowY: "auto" }}>
              <h4 style={{ margin: "0 0 12px", fontSize: 14, color: "#1e1b4b" }}>📋 MCQ History — {selectedSubject?.name}</h4>
              {mcqHistory.map((h, idx) => (
                <div key={idx} style={{ background: "#fff", border: `1px solid ${h.correct ? "#86efac" : "#fca5a5"}`, borderRadius: 10, padding: "10px 14px", marginBottom: 8 }}>
                  <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 4 }}>
                    <span style={{ fontSize: 11, padding: "2px 8px", borderRadius: 20, fontWeight: 600, background: db[h.difficulty], color: dc[h.difficulty] }}>{h.difficulty?.toUpperCase()}</span>
                    <span style={{ fontSize: 11, color: "#888" }}>{h.topic}</span>
                    <span style={{ fontSize: 13 }}>{h.correct ? "✅" : "❌"}</span>
                  </div>
                  <p style={{ margin: "4px 0", fontSize: 13, fontWeight: 600 }}>{h.question}</p>
                  <p style={{ margin: 0, fontSize: 12, color: "#555" }}>
                    Your answer: <b>{h.selected}. {h.options?.[h.selected]}</b>
                    {!h.correct && <span style={{ color: "#22c55e", marginLeft: 8 }}>✓ Correct: {h.answer}. {h.options?.[h.answer]}</span>}
                  </p>
                  {h.explanation && <p style={{ margin: "4px 0 0", fontSize: 12, color: "#888" }}>💡 {h.explanation}</p>}
                </div>
              ))}
            </div>
          )}

          <div style={{ textAlign: "center", fontSize: 13, color: "#888", marginBottom: 12 }}>
            Current level: <b style={{ color: dc[difficulty] }}>{difficulty}</b> • Answer correctly to level up!
          </div>

          {mcq && !showMcqHistory && (
            <div style={{ background: "#fff", border: "1px solid #e5e7eb", borderRadius: 16, padding: 24, boxShadow: "0 2px 8px rgba(0,0,0,0.06)" }}>
              <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 12 }}>
                <span style={{ fontSize: 11, padding: "3px 10px", borderRadius: 20, fontWeight: 600, background: db[mcq.difficulty], color: dc[mcq.difficulty] }}>{mcq.difficulty?.toUpperCase()}</span>
                <span style={{ fontSize: 12, color: "#888" }}>{mcq.topic}</span>
              </div>
              <p style={{ fontSize: 17, fontWeight: 600, marginBottom: 20, lineHeight: 1.5 }}>{mcq.question}</p>
              <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
                {Object.entries(mcq.options).map(([key, val]) => {
                  let bg = "#f9fafb", border = "1px solid #e5e7eb", color = "#111"
                  if (result) {
                    if (key === mcq.answer) { bg = "#dcfce7"; border = "2px solid #22c55e"; color = "#166534" }
                    else if (key === selected && key !== mcq.answer) { bg = "#fee2e2"; border = "2px solid #ef4444"; color = "#991b1b" }
                  } else if (key === selected) { bg = "#e0e7ff"; border = "2px solid #4f46e5" }
                  return (
                    <button key={key} onClick={() => submitMCQ(key)} disabled={!!result}
                      style={{ padding: "12px 16px", borderRadius: 10, border, background: bg, color, cursor: result ? "default" : "pointer", textAlign: "left", fontSize: 15, transition: "all 0.2s" }}>
                      <span style={{ fontWeight: 700, marginRight: 10 }}>{key}.</span>{val}
                    </button>
                  )
                })}
              </div>
              {result && (
                <div style={{ marginTop: 16, padding: 16, borderRadius: 12, background: result.correct ? "#dcfce7" : "#fee2e2", border: `1px solid ${result.correct ? "#86efac" : "#fca5a5"}` }}>
                  <p style={{ fontWeight: 700, fontSize: 16, marginBottom: 6, color: result.correct ? "#166534" : "#991b1b" }}>
                    {result.correct ? "✅ Correct!" : `❌ Wrong! Answer: ${result.correct_answer}`}
                  </p>
                  <p style={{ fontSize: 14, color: "#444", marginBottom: 10 }}>💡 {mcq.explanation}</p>
                  <div style={{ fontSize: 13, color: "#666", marginBottom: 12 }}>
                    Score: <b>{result.score_summary.correct}/{result.score_summary.total}</b> ({result.score_summary.percentage}%) •
                    Next: <b style={{ color: dc[result.new_difficulty] }}>{result.new_difficulty}</b>
                  </div>
                  <button onClick={generateMCQ} style={{ padding: "8px 20px", background: "#4f46e5", color: "#fff", border: "none", borderRadius: 8, cursor: "pointer", fontSize: 14, fontWeight: 600 }}>Next Question →</button>
                </div>
              )}
            </div>
          )}

          {!mcq && !mcqLoading && !showMcqHistory && (
            <div style={{ textAlign: "center", padding: 60, color: "#aaa" }}>
              <div style={{ fontSize: 48, marginBottom: 12 }}>🧠</div>
              <p style={{ fontSize: 15 }}>Enter a topic to generate a quiz question</p>
              <p style={{ fontSize: 13, marginTop: 6 }}>Try: {SUBJECT_MCQ_HINTS[selectedSubject?.id] || "a topic from this subject"}</p>
            </div>
          )}
        </div>
      )}
    </div>
  )

  // ── MCQ helpers (kept inside component scope) ──
  async function generateMCQ() {
    if (!mcqTopic.trim()) return
    setMcqLoading(true); setMcq(null); setSelected(null); setResult(null); setShowMcqHistory(false)
    try {
      const res = await fetch(`${API}/mcq/generate`, {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ topic: mcqTopic, student_id: user?.username || "default", subject: selectedSubject.id })
      })
      if (!res.ok) { const e = await res.json(); throw new Error(e.detail) }
      setMcq(await res.json())
    } catch (e) { alert("Error: " + e.message) }
    finally { setMcqLoading(false) }
  }

  async function submitMCQ(choice) {
    if (result) return
    setSelected(choice)
    try {
      const res = await fetch(`${API}/mcq/submit`, {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          student_id: user?.username || "default", selected: choice,
          correct_answer: mcq.answer, question: mcq.question,
          difficulty: mcq.difficulty, subject: selectedSubject.id, mcq
        })
      })
      const data = await res.json()
      setResult(data); setScore(data.score_summary); setDifficulty(data.new_difficulty)
      setMcqHistory(prev => [...prev, {
        question: mcq.question, options: mcq.options, answer: mcq.answer,
        explanation: mcq.explanation, topic: mcq.topic, difficulty: mcq.difficulty,
        selected: choice, correct: data.correct
      }])
    } catch { alert("Error submitting") }
  }
}