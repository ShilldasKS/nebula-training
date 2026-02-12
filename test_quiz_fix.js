
const N8N_WEBHOOK_URL = "https://viewable-tanesha-preparatively.ngrok-free.dev/webhook/nebula-onboarding-antigravity";

// Mock apiService behavior with new isList param
async function callN8n(payload, isList = false) {
    try {
        const response = await fetch(N8N_WEBHOOK_URL, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload)
        });
        const data = await response.json();

        if (isList) {
            if (Array.isArray(data) && data.length > 0 && 'json' in data[0]) {
                return data.map((item) => item.json);
            }
            if (Array.isArray(data)) {
                return data;
            }
            const result = data.output || data.data || data;
            return Array.isArray(result) ? result : [result];
        }

        const result = Array.isArray(data) ? data[0] : data;
        return result.json || result;
    } catch (e) {
        console.error("Error:", e.message);
        return [];
    }
}

async function getQuizQuestions() {
    console.log("Requesting quiz...");
    const rawQuestions = await callN8n({
        action: 'quiz',
        role: 'Developer',
        topics: ["Topic A"],
        email: 'shilldas@nebula.in'
    }, true); // Expect list

    console.log("Raw Response from callN8n:", JSON.stringify(rawQuestions, null, 2));

    // Simulate parsing logic
    try {
        const items = Array.isArray(rawQuestions) ? rawQuestions : [];
        const mapped = items.map((item) => {
            const options = item.buttons?.map((b) => b.text) || item.options || [];
            let correct = item.correct_option || item.correct || "";

            if (correct.startsWith("Option ")) {
                const charCode = correct.split(" ")[1];
                const index = charCode.charCodeAt(0) - 65;
                if (index >= 0 && index < options.length) correct = options[index];
            }

            return {
                q: item.question_text || item.q,
                options,
                correct
            };
        });

        console.log("\nFinal Mapped Questions:");
        console.log(JSON.stringify(mapped, null, 2));
    } catch (e) {
        console.error("Parsing Error:", e);
    }
}

getQuizQuestions();
