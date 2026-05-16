/* ai.js — AI Assistant & Smart Suggestions */

window.AI = (() => {
  // ── Smart Suggestion Logic ──────────────────────────────
  function initSmartSuggest() {
    const suggestBtn = document.getElementById('ai-suggest-btn');
    if (!suggestBtn) return;

    suggestBtn.addEventListener('click', async () => {
      suggestBtn.classList.add('loading');
      suggestBtn.querySelector('svg').style.animation = 'spin 1s linear infinite';
      
      // Simulate API Call for AI
      await new Promise(r => setTimeout(r, 1200));

      const tasksToSuggest = [
        "Review quarterly OKRs with the team",
        "Refactor the authentication flow for security",
        "Optimize database indexing for faster queries"
      ];

      const suggestedTask = tasksToSuggest[Math.floor(Math.random() * tasksToSuggest.length)];
      
      if (window.Tasks && window.Tasks.openTaskModal) {
        // Open the modal pre-filled with the suggestion
        const mockTask = {
          title: `[AI] ${suggestedTask}`,
          description: "This task was automatically suggested by TaskFlow AI based on your recent activity.",
          priority: "medium",
          status: "todo",
          labels: ["ai-suggested"]
        };
        Tasks.openTaskModal(mockTask, document.getElementById('view-tasks'));
      }
      
      suggestBtn.querySelector('svg').style.animation = 'none';
      if (window.Toast) Toast.info('AI generated a smart suggestion for you!');
    });
  }

  // ── Render AI View ──────────────────────────────────────
  async function render(container) {
    container.innerHTML = `
      <div class="ai-view-container fade-in">
        <div class="ai-header">
          <div class="ai-spark-icon">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 2l3 6 6 3-6 3-3 6-3-6-6-3 6-3z"/></svg>
          </div>
          <h2 class="section-title" style="margin-bottom:0;">AI Copilot</h2>
        </div>
        <p class="ai-subtitle">I can help you organize tasks, predict bottlenecks, and optimize your workflow.</p>
        
        <div class="ai-chat-box">
          <div class="ai-messages" id="ai-chat-messages">
            <div class="ai-message assistant">
              <div class="msg-avatar">AI</div>
              <div class="msg-bubble">Hello! I am your TaskFlow AI. How can I assist you with your projects today?</div>
            </div>
          </div>
          <div class="ai-input-area">
            <input type="text" id="ai-chat-input" placeholder="Ask AI to analyze your tasks..." autocomplete="off" />
            <button class="btn btn-primary btn-sm" id="ai-chat-send">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="16" height="16"><line x1="22" y1="2" x2="11" y2="13"/><polygon points="22 2 15 22 11 13 2 9 22 2"/></svg>
            </button>
          </div>
        </div>
        
        <div class="ai-insights-grid" style="margin-top:var(--sp-6);">
          <h3 class="chart-title">AI Workflow Insights</h3>
          <div class="analytics-grid">
             <div class="chart-card">
               <h4 class="chart-title" style="font-size:var(--fs-sm); color:var(--c-primary-h);">Productivity Trend</h4>
               <p style="font-size:var(--fs-sm); color:var(--c-text-2);">Your team is completing tasks 15% faster this week. The AI detects an optimal velocity pattern.</p>
             </div>
             <div class="chart-card">
               <h4 class="chart-title" style="font-size:var(--fs-sm); color:var(--c-critical);">Bottleneck Warning</h4>
               <p style="font-size:var(--fs-sm); color:var(--c-text-2);">3 High Priority tasks in "Review" have been stagnant for over 48 hours. Consider reassigning them.</p>
             </div>
          </div>
        </div>
      </div>
    `;

    // Inject AI styles dynamically if not present
    if (!document.getElementById('ai-styles')) {
      const style = document.createElement('style');
      style.id = 'ai-styles';
      style.textContent = `
        .ai-view-container { display: flex; flex-direction: column; height: 100%; max-width: 900px; margin: 0 auto; }
        .ai-header { display: flex; align-items: center; gap: var(--sp-3); margin-bottom: var(--sp-2); }
        .ai-spark-icon { 
          width: 40px; height: 40px; border-radius: var(--r-md);
          background: linear-gradient(135deg, var(--c-primary), var(--c-secondary));
          display: flex; align-items: center; justify-content: center;
          color: #fff; box-shadow: var(--shadow-glow);
          animation: floatOrb 3s infinite alternate;
        }
        .ai-subtitle { color: var(--c-text-2); margin-bottom: var(--sp-5); font-size: var(--fs-md); }
        .ai-chat-box { 
          flex: 1; min-height: 400px; background: var(--c-bg-3); border: 1px solid var(--c-border);
          border-radius: var(--r-lg); display: flex; flex-direction: column; overflow: hidden;
          backdrop-filter: var(--glass-blur); -webkit-backdrop-filter: var(--glass-blur);
          box-shadow: inset 0 0 40px rgba(255,255,255,0.01);
        }
        .ai-messages { flex: 1; padding: var(--sp-5); overflow-y: auto; display: flex; flex-direction: column; gap: var(--sp-4); }
        .ai-message { display: flex; align-items: flex-start; gap: var(--sp-3); max-width: 85%; }
        .ai-message.assistant { align-self: flex-start; }
        .ai-message.user { align-self: flex-end; flex-direction: row-reverse; }
        .msg-avatar { 
          width: 32px; height: 32px; border-radius: 50%; display: flex; align-items: center; justify-content: center;
          font-size: 11px; font-weight: 700; flex-shrink: 0;
        }
        .assistant .msg-avatar { background: linear-gradient(135deg, var(--c-primary), var(--c-secondary)); color: #fff; }
        .user .msg-avatar { background: var(--c-surface-2); color: var(--c-text); border: 1px solid var(--c-border); }
        .msg-bubble { 
          padding: 12px 16px; border-radius: var(--r-md); font-size: var(--fs-sm); line-height: 1.5;
        }
        .assistant .msg-bubble { background: rgba(107, 77, 255, 0.1); border: 1px solid rgba(107, 77, 255, 0.2); color: var(--c-text); border-top-left-radius: 2px; }
        .user .msg-bubble { background: var(--c-surface); border: 1px solid var(--c-border); color: var(--c-text); border-top-right-radius: 2px; }
        .ai-input-area { 
          padding: var(--sp-3); border-top: 1px solid var(--c-border); display: flex; gap: var(--sp-2);
          background: rgba(0,0,0,0.2);
        }
        .ai-input-area input { 
          flex: 1; background: var(--c-surface); border: 1px solid var(--c-border);
          padding: 10px 14px; border-radius: var(--r-full); color: var(--c-text);
        }
        .ai-input-area input:focus { border-color: var(--c-primary); }
        .ai-magic-btn { position: relative; overflow: hidden; border: 1px solid var(--c-primary-h); color: var(--c-primary-h) !important; }
        .ai-magic-btn:hover { background: rgba(255,77,133,0.1) !important; box-shadow: 0 0 15px rgba(255,77,133,0.3); }
      `;
      document.head.appendChild(style);
    }

    const chatSend = container.querySelector('#ai-chat-send');
    const chatInput = container.querySelector('#ai-chat-input');
    const chatMessages = container.querySelector('#ai-chat-messages');

    const handleSend = async () => {
      const text = chatInput.value.trim();
      if (!text) return;

      // User msg
      chatMessages.innerHTML += `
        <div class="ai-message user slide-in">
          <div class="msg-avatar">U</div>
          <div class="msg-bubble">${text.replace(/</g, "&lt;")}</div>
        </div>
      `;
      chatInput.value = '';
      chatMessages.scrollTop = chatMessages.scrollHeight;

      // AI loading
      const loadingId = 'loading-' + Date.now();
      chatMessages.innerHTML += `
        <div class="ai-message assistant slide-in" id="${loadingId}">
          <div class="msg-avatar">AI</div>
          <div class="msg-bubble" style="display:flex; gap:4px; align-items:center;">
             <div style="width:6px;height:6px;background:var(--c-primary);border-radius:50%;animation:pulse-dot 1s infinite alternate;"></div>
             <div style="width:6px;height:6px;background:var(--c-primary);border-radius:50%;animation:pulse-dot 1s infinite .3s alternate;"></div>
             <div style="width:6px;height:6px;background:var(--c-primary);border-radius:50%;animation:pulse-dot 1s infinite .6s alternate;"></div>
          </div>
        </div>
      `;
      chatMessages.scrollTop = chatMessages.scrollHeight;

      await new Promise(r => setTimeout(r, 1500));
      
      const el = document.getElementById(loadingId);
      if(el) el.remove();

      // Mock AI response
      const responses = [
        "I've analyzed your workflow. You might want to break down 'Database Refactor' into smaller subtasks.",
        "Based on team velocity, you're on track to complete the current sprint by Thursday.",
        "Consider scheduling a sync for the tasks in the 'Review' column to avoid bottlenecks."
      ];
      const reply = responses[Math.floor(Math.random() * responses.length)];

      chatMessages.innerHTML += `
        <div class="ai-message assistant slide-in">
          <div class="msg-avatar">AI</div>
          <div class="msg-bubble">${reply}</div>
        </div>
      `;
      chatMessages.scrollTop = chatMessages.scrollHeight;
    };

    chatSend.onclick = handleSend;
    chatInput.onkeydown = (e) => { if(e.key === 'Enter') handleSend(); };
  }

  // Hook init
  window.addEventListener('DOMContentLoaded', initSmartSuggest);

  return { render, initSmartSuggest };
})();
