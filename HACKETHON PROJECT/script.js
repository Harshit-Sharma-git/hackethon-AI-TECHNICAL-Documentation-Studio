
    // ---------- GEMINI AI SETUP ----------
    const STORAGE_KEY = "docforge_gemini_key";
    let geminiKey = localStorage.getItem(STORAGE_KEY) || "";
    let currentTemplate = "standard";  // standard, api, minimal
    let currentMarkdownContent = "";

    // DOM elements
    const codeInput = document.getElementById("codeInputArea");
    const repoInput = document.getElementById("githubRepoField");
    const apiInput = document.getElementById("apiEndpointField");
    const apiKeyInput = document.getElementById("apiKeyField");
    const generateBtn = document.getElementById("generateDocsBtn");
    const copyBtn = document.getElementById("copyMarkdownBtn");
    const downloadBtn = document.getElementById("downloadMarkdownBtn");
    const statusDiv = document.getElementById("liveStatusMsg");
    const outputDiv = document.getElementById("outputContainer");

    if (geminiKey) apiKeyInput.value = geminiKey;
    apiKeyInput.addEventListener("input", (e) => {
        const key = e.target.value.trim();
        if (key) {
            localStorage.setItem(STORAGE_KEY, key);
            geminiKey = key;
            setStatus("✅ API key saved. Ready to generate!", false);
        } else {
            localStorage.removeItem(STORAGE_KEY);
            geminiKey = "";
            setStatus("⚠️ API key removed. Please add key for AI generation.", true);
        }
    });

    // template selector
    const templatePills = document.querySelectorAll(".pill-template");
    templatePills.forEach(pill => {
        pill.addEventListener("click", () => {
            templatePills.forEach(p => p.classList.remove("active"));
            pill.classList.add("active");
            if (pill.dataset.template === "standard") currentTemplate = "standard";
            else if (pill.dataset.template === "api") currentTemplate = "api";
            else if (pill.dataset.template === "minimal") currentTemplate = "minimal";
            setStatus(`Template: ${currentTemplate.toUpperCase()} mode. Generate docs to see changes.`);
        });
    });

    function setStatus(msg, isError = false) {
        statusDiv.innerHTML = `<i class="fas ${isError ? 'fa-exclamation-triangle' : 'fa-circle-info'}"></i> ${msg}`;
        if (isError) statusDiv.style.background = "#fee2e2";
        else statusDiv.style.background = "";
        setTimeout(() => {
            if (!isError) statusDiv.style.background = "";
        }, 2800);
    }

    // generate dynamic prompt based on template
    function buildAdaptivePrompt(code, repo, endpoint, templateType) {
        const codeSnippet = code.trim() || "// No code provided, but generate useful developer documentation with generic patterns.";
        let extraInstructions = "";
        if (templateType === "api") {
            extraInstructions = "Focus heavily on API documentation: endpoints, request/response examples, authentication, error codes, and OpenAPI-like structure. Include full API reference section.";
        } else if (templateType === "minimal") {
            extraInstructions = "Generate compact but professional docs: quick start, core functions explanation (in code), essential API usage, and a detailed changelog summary of version 1.0.0 features. Keep concise.";
        } else {
            extraInstructions = "Provide a complete README: overview, features, installation, configuration, usage examples, function/method deep dive, API integration, deployment, and a changelog.";
        }

        return `You are DocuForge, an elite technical documentation engine. Generate high-quality markdown documentation.

CONTEXT:
- Source code:
\`\`\`
${codeSnippet}
\`\`\`
- GitHub repository (if any): ${repo || "Not provided — use generic best practices"}
- API endpoint reference: ${endpoint || "Not provided — infer from code patterns"}

TEMPLATE MODE: ${templateType.toUpperCase()}
${extraInstructions}

Requirements to fulfill 100%:
1. README structure (Title, badges, description)
2. Function explanations — parse the code: list each main function, parameters, returns, usage examples.
3. API documentation (even if endpoint missing, propose realistic endpoints based on code or standard patterns).
4. Setup Instructions (install dependencies, environment variables, run commands).
5. Changelog / Summary (major features, improvements, initial release notes).
Use markdown with headers, code blocks, bullet lists, and ensure clarity for developers. Return ONLY valid markdown. No extra text before/after.
`;
    }

    async function callGemini(promptText) {
        if (!geminiKey || geminiKey.length < 15) {
            throw new Error("Invalid or missing Gemini API Key. Add your key from Google AI Studio.");
        }
        const url = `https://generativelanguage.googleapis.com/v1beta/models/gemini-1.5-flash:generateContent?key=${geminiKey}`;
        const payload = {
            contents: [{ parts: [{ text: promptText }] }],
            generationConfig: { temperature: 0.35, maxOutputTokens: 2800, topP: 0.95 }
        };
        const resp = await fetch(url, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(payload)
        });
        if (!resp.ok) {
            const errBody = await resp.json().catch(() => ({}));
            throw new Error(`Gemini Error ${resp.status}: ${errBody.error?.message || resp.statusText}`);
        }
        const data = await resp.json();
        const text = data.candidates?.[0]?.content?.parts?.[0]?.text;
        if (!text) throw new Error("Empty response from Gemini");
        return text;
    }

    async function handleGenerate() {
        const code = codeInput.value;
        const repo = repoInput.value.trim();
        const endpoint = apiInput.value.trim();
        if (!code && !repo && !endpoint) {
            setStatus("⚠️ Please provide code, GitHub URL or API endpoint to generate intelligent docs.", true);
            return;
        }
        if (!geminiKey) {
            setStatus("🔐 Gemini API Key required. Enter your key above (free at makersuite.google.com)", true);
            return;
        }
        setStatus("🧠 AI is reasoning over code, generating comprehensive documentation ...", false);
        generateBtn.disabled = true;
        generateBtn.innerHTML = '<i class="fas fa-spinner fa-pulse"></i> Generating docs...';

        try {
            const prompt = buildAdaptivePrompt(code, repo, endpoint, currentTemplate);
            const markdownResult = await callGemini(prompt);
            currentMarkdownContent = markdownResult;
            // render in output
            outputDiv.innerHTML = `<pre style="white-space: pre-wrap; font-family: 'Fira Code', monospace; font-size: 0.8rem; line-height: 1.4;">${escapeHtml(currentMarkdownContent)}</pre>`;
            setStatus("🎉 Documentation ready! Copy or download .md file.");
            highlightCodeBlocksInPreview();
        } catch (err) {
            console.error(err);
            setStatus(`❌ Generation failed: ${err.message}`, true);
            outputDiv.innerHTML = `<pre style="color:#f43f5e;">Error: ${err.message}\n\n💡 Verify API key & ensure valid credit. Try refreshing or paste shorter code.</pre>`;
            currentMarkdownContent = "";
        } finally {
            generateBtn.disabled = false;
            generateBtn.innerHTML = '<i class="fas fa-brain"></i> Generate Intelligent Docs';
        }
    }

    function highlightCodeBlocksInPreview() {
        const blocks = outputDiv.querySelectorAll('pre code');
        blocks.forEach(block => hljs.highlightElement(block));
        // fallback: if no code tags but has pre content, convert inner pre to have code?
        if (!blocks.length) {
            const pres = outputDiv.querySelectorAll('pre');
            pres.forEach(pre => {
                if (!pre.querySelector('code')) {
                    const inner = pre.innerHTML;
                    pre.innerHTML = `<code>${inner}</code>`;
                    hljs.highlightElement(pre.querySelector('code'));
                }
            });
        }
    }

    function escapeHtml(str) {
        return str.replace(/[&<>]/g, function(m) {
            if (m === '&') return '&amp;';
            if (m === '<') return '&lt;';
            if (m === '>') return '&gt;';
            return m;
        });
    }

    function copyMarkdown() {
        if (!currentMarkdownContent) {
            setStatus("No documentation generated yet. Click 'Generate Intelligent Docs'.", true);
            return;
        }
        navigator.clipboard.writeText(currentMarkdownContent).then(() => {
            setStatus("📋 Markdown copied to clipboard!");
        }).catch(() => setStatus("Copy failed", true));
    }

    function downloadMarkdown() {
        if (!currentMarkdownContent) {
            setStatus("Nothing to download. Generate documentation first.", true);
            return;
        }
        const blob = new Blob([currentMarkdownContent], { type: "text/markdown" });
        const url = URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = url;
        a.download = `docforge_${new Date().toISOString().slice(0,19)}.md`;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        URL.revokeObjectURL(url);
        setStatus("⬇️ Downloaded as .md file");
    }

    // Dark/Light with advanced persistence
    function initAdvancedTheme() {
        const isDark = localStorage.getItem("docforge_theme") === "dark";
        if (isDark) document.body.classList.add("dark");
        const themeBtn = document.getElementById("globalThemeBtn");
        const hljsTheme = document.getElementById("hljs-theme");
        themeBtn.addEventListener("click", () => {
            document.body.classList.toggle("dark");
            const newTheme = document.body.classList.contains("dark") ? "dark" : "light";
            localStorage.setItem("docforge_theme", newTheme);
            if (newTheme === "dark") {
                hljsTheme.href = "https://cdnjs.cloudflare.com/ajax/libs/highlight.js/11.9.0/styles/github-dark.min.css";
            } else {
                hljsTheme.href = "https://cdnjs.cloudflare.com/ajax/libs/highlight.js/11.9.0/styles/github.min.css";
            }
            // rehighlight if needed
            if (currentMarkdownContent) highlightCodeBlocksInPreview();
        });
        const currentTheme = localStorage.getItem("docforge_theme") === "dark" ? "dark" : "light";
        if (currentTheme === "dark") hljsTheme.href = "https://cdnjs.cloudflare.com/ajax/libs/highlight.js/11.9.0/styles/github-dark.min.css";
        else hljsTheme.href = "https://cdnjs.cloudflare.com/ajax/libs/highlight.js/11.9.0/styles/github.min.css";
    }

    // Fill example for better UX
    function setExampleData() {
        if (!codeInput.value) {
            codeInput.value = `// smart image resizer utility
async function optimizeImage(file, maxWidth = 800) {
  const bitmap = await createImageBitmap(file);
  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d');
  const ratio = maxWidth / bitmap.width;
  canvas.width = maxWidth;
  canvas.height = bitmap.height * ratio;
  ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  return new Promise((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.8));
}

// rate limiter factory
function rateLimiter(limit, windowMs) {
  const requests = [];
  return function(fn) {
    const now = Date.now();
    const recent = requests.filter(t => t > now - windowMs);
    if (recent.length >= limit) throw new Error('Rate limit exceeded');
    requests.push(now);
    return fn();
  }
}`;
            apiInput.value = "/api/v1/image/upload";
            repoInput.value = "https://github.com/example/image-kit";
        }
    }
    setExampleData();

    // attach event listeners
    generateBtn.addEventListener("click", handleGenerate);
    copyBtn.addEventListener("click", copyMarkdown);
    downloadBtn.addEventListener("click", downloadMarkdown);
    initAdvancedTheme();
    setStatus("✨ Pro mode active — AI will produce function explanations, API docs, setup & changelog.");
