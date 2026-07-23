import './TopBar.css';

import React, {
  useEffect,
  useRef,
  useState,
} from 'react';

import {
  FaCloudSun,
  FaHeartbeat,
  FaMoon,
  FaSignOutAlt,
  FaTint,
  FaWalking,
} from 'react-icons/fa';
import { FiSettings } from 'react-icons/fi';
import { useNavigate } from 'react-router-dom';

import logo from '../media/app_logo-removebg-preview.png';

const TopBar = ({ onMenuClick }) => {
    const token = localStorage.getItem("token");
    const navigate = useNavigate();
    const [settingsOpen, setSettingsOpen] = useState(false);
    const settingsRef = useRef();

    // Close dropdown when clicking outside
    useEffect(() => {
        if (!settingsOpen) return;
        const handleClick = (e) => {
            if (settingsRef.current && !settingsRef.current.contains(e.target)) {
                setSettingsOpen(false);
            }
        };
        document.addEventListener("mousedown", handleClick);
        return () => document.removeEventListener("mousedown", handleClick);
    }, [settingsOpen]);

    const handleMenu = (menu) => {
        setSettingsOpen(false);
        if (onMenuClick && menu != "logout") {
            onMenuClick(menu);
        } else {
            // Fallback: navigate to settings page with tab
             if (menu === "logout") {

            localStorage.removeItem("token");
            sessionStorage.clear();
            navigate("/login");
            } else if (menu === "hr") {
                localStorage.getItem("token");
                navigate("/settings", { state: { tab: "hr" } });
            } else if (menu === "bp") {
                localStorage.getItem("token");
                navigate("/settings", { state: { tab: "bp" } });
            } else if (menu === "spo2") {
                localStorage.getItem("token");
                navigate("/settings", { state: { tab: "spo2" } });
            } else if (menu === "steps") {
                localStorage.getItem("token");
                navigate("/settings", { state: { tab: "steps" } });
            }
             else if (menu === "sleep") {
                localStorage.getItem("token");
                navigate("/settings", { state: { tab: "sleep" } });
            }
        }
    };

    return (
        <header className="topbar-root">
<div
  className="topbar-title"
  style={{ 
    display: "flex", 
    alignItems: "center", 
    gap: "10px"          // space between image & text
  }}
>
  <img
    src={logo}
    alt="Avatar"
    style={{
      width: "40px",
      height: "40px",
      borderRadius: "50%",
      objectFit: "contain",
      backgroundColor: "#fff",
      padding: "3px",
      display: "block"
    }}
  />
  <span className="topbar-title">
    HealthNudge Agent Emulation System
  </span>
</div>
            <div className="topbar-actions" ref={settingsRef}>
                {/* <button
                    className="topbar-action-btn"
                    onClick={async () => {
                        const token = localStorage.getItem("token");
                        try {
                            const res = await authFetch(`${BACKEND_API}/agents/generate-data`, {
                                method: "POST",
                                headers: { Authorization: `Bearer ${token}` }
                            });
                            if (!res.ok) {
                                const msg = await res.text();
                                alert("Failed to generate data: " + msg);
                            } else {
                                alert("Data generation triggered!");
                            }
                        } catch (err) {
                            alert("Failed to connect to backend: " + err.message);
                        }
                    }}
                >
                    Test Generate Data
                </button> */}
                <button
                    className="topbar-action-btn"
                    onClick={() => navigate("/agent-list")}
                >
                    Agents
                </button>
                <button
                    className="topbar-action-btn"
                    onClick={() => navigate("/nudge")}
                >
                    Nudge Studio
                </button>
                <button
                    className="topbar-action-btn"
                    onClick={() => navigate("/nudge-client")}
                    style={{ background: "#1d4ed8", borderColor: "#1d4ed8" }}
                >
                    Agentic RAG
                </button>
                <button
                    className="topbar-action-btn"
                    onClick={() => navigate("/questionnaire")}
                >
                    Questionnaire
                </button>
                <button
                    className="topbar-settings-btn"
                    onClick={() => setSettingsOpen((v) => !v)}
                    title="Settings"
                    style={{
                        background: "transparent",
                        color: "#fff",
                        border: "none",
                        padding: "6px 10px",
                        borderRadius: "5px",
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "center",
                    }}
                >
                    <FiSettings size={20} color="#fff" />
                </button>
                {settingsOpen && (
                    <div className="topbar-dropdown">
                        <button onClick={() => handleMenu("hr")}>
                            <FaHeartbeat /> Heart Rate Settings
                        </button>
                        <button onClick={() => handleMenu("bp")}>
                            <FaTint /> BP Range Settings
                        </button>
                        <button onClick={() => handleMenu("spo2")}>
                            <FaCloudSun /> SpO₂ Range Settings
                        </button>
                        <button onClick={() => handleMenu("steps")}>
                            <FaWalking /> Steps Range Settings
                        </button>
                         <button onClick={() => handleMenu("sleep")}>
                            <FaMoon /> Sleep Range Settings
                        </button>
                        <hr style={{ margin: "8px 0", borderColor: "#ccc", background: "#ccc", height: "1px" }} />
                        <button onClick={() => handleMenu("logout")}>
                            <FaSignOutAlt /> Logout
                        </button>
                    </div>
                )}
            </div>
        </header>
    );
};

export default TopBar;
