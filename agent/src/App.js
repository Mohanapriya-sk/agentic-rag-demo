import axios from 'axios';
import {
  BrowserRouter as Router,
  Navigate,
  Route,
  Routes,
  useNavigate,
} from 'react-router-dom';

import AgentForm from './pages/AgentForm';
import AgentGeneratedData from './pages/AgentGeneratedData';
import AgentList from './pages/AgentList';
import EditAgent from './pages/EditAgent';
import Login from './pages/login';
import NudgeClientPage from './pages/NudgeClientPage';
import NudgePage from './pages/NudgePage';
import QuestionnairePage from './pages/QuestionnairePage';
import SettingsPage from './pages/SettingsPage';

// Global axios interceptor — catches 401/403 from ANY axios call in any page
axios.interceptors.response.use(
  (response) => response,
  (error) => {
    if (error.response && (error.response.status === 401 || error.response.status === 403)) {
      localStorage.removeItem("token");
      window.location.href = "/agent_fa39bd2c/login";
    }
    return Promise.reject(error);
  }
);

// Decode JWT and check expiry without a library
function isTokenValid() {
  const token = localStorage.getItem("token");
  if (!token) return false;
  try {
    const payload = JSON.parse(atob(token.split('.')[1]));
    // exp is in seconds; Date.now() is ms
    if (payload.exp && payload.exp * 1000 < Date.now()) {
      localStorage.removeItem("token");
      return false;
    }
    return true;
  } catch {
    localStorage.removeItem("token");
    return false;
  }
}

// Protected route — redirects to /login if token is missing or expired
function PrivateRoute({ children }) {
  if (!isTokenValid()) {
    return <Navigate to="/login" replace />;
  }
  return children;
}

function App() {
  return (
    <Router basename="/agent_fa39bd2c">
      <Routes>
        <Route path="/login" element={<LoginWrapper />} />

        <Route path="/agent-form"              element={<PrivateRoute><AgentForm /></PrivateRoute>} />
        <Route path="/agent-list"              element={<PrivateRoute><AgentList /></PrivateRoute>} />
        <Route path="/edit-agent/:id"          element={<PrivateRoute><EditAgent /></PrivateRoute>} />
        <Route path="/agents/:id"              element={<PrivateRoute><AgentForm /></PrivateRoute>} />
        <Route path="/settings"                element={<PrivateRoute><SettingsPage /></PrivateRoute>} />
        <Route path="/agents/:id/generate-data" element={<PrivateRoute><AgentGeneratedData /></PrivateRoute>} />
        <Route path="/nudge"                   element={<PrivateRoute><NudgePage key="nudge-v2" /></PrivateRoute>} />
        <Route path="/nudge-legacy"            element={<PrivateRoute><NudgePage key="nudge-v1" submitEndpoint="/legacy/nudge/submit" /></PrivateRoute>} />
        <Route path="/nudge-client"            element={<PrivateRoute><NudgeClientPage /></PrivateRoute>} />
        <Route path="/questionnaire"           element={<QuestionnairePage />} />
        <Route path="/public/questionnaire"    element={<QuestionnairePage />} />

        {/* Default redirect */}
        <Route path="*" element={<Navigate to="/login" replace />} />
      </Routes>
    </Router>
  );
}

const LoginWrapper = () => {
  const navigate = useNavigate();
  const handleLoginSuccess = () => {
    navigate("/agent-form");
  };
  return <Login onLoginSuccess={handleLoginSuccess} />;
};

export default App;
