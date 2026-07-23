import './login.css';

import React, { useState } from 'react';

import axios from 'axios';
import {
  FaEye,
  FaEyeSlash,
} from 'react-icons/fa';

import { BACKEND_API } from '../config';
import logo from '../media/app_logo-removebg-preview.png';

const Login = ({ onLoginSuccess }) => {
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [passwordFocused, setPasswordFocused] = useState(false);

  


  const handleLogin = async (e) => {
    e.preventDefault();
    setError("");
    setLoading(true);

    try {
      const response = await axios.post(`${BACKEND_API}/login`, {
        username,
        password,
      });

      if (response.data && response.data.access_token) {
        localStorage.setItem("token", response.data.access_token);
        onLoginSuccess();
      } else {
        setError("Invalid username or password");
      }
    } catch (err) {
      setError("Invalid username or password");
    }
    setLoading(false);
  };

  return (
    <div className="login-container">
      {/* Left side */}
      <div className="login-left">
        {/* <FaUserShield size={64} color="#36c0ff" /> */}
        <h1 className="login-title">
          HealthNudge<br />Agent Emulation Portal
        </h1>
      </div>

      {/* Right side */}
      <div className="login-right">
        <div className="login-form-container">
          <img
            src={logo}
            alt="Logo"
            style={{ width: "52px", height: "auto", display: "block", marginTop: "60px", }}
          />
          <div className="login-header">
            {/* <FaUserShield size={38} color="#36c0ff" /> */}
            <h2>Admin Login</h2>
          </div>
          <form onSubmit={handleLogin} className="form">
          
            <input
              type="text"
              placeholder="Username"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              className="input"
              required
              autoFocus
              autoComplete="username"
              style={{ borderColor: "#36c0ff" }}
            />
            <br/>
            <div className="password-wrapper" style={{ position: "relative" }}>
              <input
                type={showPassword ? "text" : "password"}
                placeholder="Password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="input"
                required
                autoComplete="current-password"
                onFocus={() => setPasswordFocused(true)}
               
                style={{ borderColor: "#36c0ff",paddingRight: passwordFocused ? "40px" : "12px"}}
              />
            {passwordFocused && (
              <span
                onClick={() => setShowPassword(!showPassword)}
                style={{
                  position: "absolute",
                  right: "20px",
                  top: "38%",
                  transform: "translateY(-50%)",
                  cursor: "pointer",
                  color: "#36c0ff"
                }}
              >
                {showPassword ? <FaEyeSlash /> : <FaEye />}
              </span>
            )}
            </div>

            <br/>
            <button type="submit" className="button" disabled={loading}>
              {loading ? "Logging in..." : "Login"}
            </button>
          </form>
          {error && <p className="error">{error}</p>}
          <div className="demo-info">
            Demo: <b>admin</b> / <b>admin123</b>
          </div>
        </div>
      </div>
    </div>
  );
};

export default Login;
