
import { N8N_WEBHOOK_URL } from "../constants";
import { UserRole, QuizQuestion } from "../types";

async function callN8n(payload: any, isList = false) {
  try {
    const response = await fetch(N8N_WEBHOOK_URL, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(payload),
    });

    if (!response.ok) {
      throw new Error(`N8N Error: ${response.statusText}`);
    }

    const data = await response.json();

    // If we expect a list, try to preserve the array structure
    if (isList) {
      // Case: [ { json: ... }, { json: ... } ] -> map to [ ..., ... ]
      if (Array.isArray(data) && data.length > 0 && 'json' in data[0]) {
        return data.map((item: any) => item.json);
      }
      // Case: [ {...}, {...} ] -> return as is
      if (Array.isArray(data)) {
        return data;
      }
      // Case: { output: [ ... ] } or similar wrapping
      const result = data.output || data.data || data;
      return Array.isArray(result) ? result : [result];
    }

    // Default behavior for single-object responses (login, topic content)
    const result = Array.isArray(data) ? data[0] : data;
    return result.json || result;
  } catch (error) {
    console.error("API call to n8n failed:", error);
    throw error;
  }
}

/**
 * Helper to extract strings from various topic structures
 */
function parseTopics(data: any): string[] {
  const raw = data.topics || data.list || data.data || data.output || data;
  let topics: string[] = [];

  if (Array.isArray(raw)) {
    // Sort by topic_index if available
    const sorted = [...raw].sort((a, b) => {
      if (typeof a === 'object' && typeof b === 'object' && 'topic_index' in a && 'topic_index' in b) {
        return (a.topic_index as number) - (b.topic_index as number);
      }
      return 0;
    });

    topics = sorted.map(item => {
      if (typeof item === 'string') return item;
      if (typeof item === 'object') return item.topic_title || item.topic || item.name || JSON.stringify(item);
      return String(item);
    });
  } else if (typeof raw === 'string') {
    if (raw.includes('\n')) topics = raw.split('\n');
    else if (raw.includes(',')) topics = raw.split(',');
    else topics = [raw];
  }

  return topics.map(t => t.trim()).filter(t => t.length > 0);
}

/**
 * Verifies credentials and fetches employee profile from Supabase via n8n
 */
export async function loginEmployee(email: string, password?: string) {
  return await callN8n({
    action: 'login',
    email,
    password,
    timestamp: new Date().toISOString()
  });
}

/**
 * Updates the employee's progress in the Supabase 'employees' table
 */
export async function updateProgress(email: string, topicIndex: number, role?: UserRole) {
  // Shift to 1-based index for backend persistence
  const backendIndex = topicIndex + 1;
  return await callN8n({
    action: 'update_progress',
    email,
    topicIndex: backendIndex,
    role,
    lastActive: new Date().toISOString()
  });
}

/**
 * Saves the selected role to the database via n8n
 */
export async function saveUserRole(email: string, role: UserRole) {
  return await callN8n({
    action: 'save_role',
    email,
    role
  });
}

export async function getOnboardingTopics(role: UserRole, email: string): Promise<string[]> {
  try {
    const data = await callN8n({
      action: 'get_topics',
      role,
      email
    });

    // Check if response is just a confirmation message
    if (data && (data.role_saved || (Array.isArray(data) && data.length > 0 && data[0].role_saved))) {
      console.log("Role saved successfully. Proceeding to fetch topics from welcome message.");
      return [];
    }

    return parseTopics(data);
  } catch (e) {
    console.error("Topic fetching failed", e);
    return [];
  }
}

export async function getWelcomeMessage(role: UserRole, email: string): Promise<{ message: string, topics: string[] }> {
  const data = await callN8n({
    action: 'welcome',
    role,
    email,
    timestamp: new Date().toISOString()
  });

  const message = data.text || data.message || data.output || `Welcome to the team, ${role}!`;
  const topics = parseTopics(data);

  return { message, topics };
}

export async function getTopicContent(topic: string, role: UserRole, email: string, topicIndex: number = 0) {
  // Shift to 1-based index for backend
  const backendIndex = topicIndex + 1;
  const data = await callN8n({
    action: 'topic',
    topic,
    role,
    email,
    topic_index: backendIndex
  });
  // Check for nested output structure from n8n (e.g. { output: { Content: "..." } })
  let content = "";
  if (data.output && typeof data.output === 'object') {
    content = data.output.Content || data.output.content || data.output.text || data.output.description || "";
  } else {
    content = data.text || data.content || data.description || data.output || "";
  }

  if (!content) return "Content for this module is currently being updated by the team.";

  // Fix literal \n characters from JSON response
  return content.replace(/\\n/g, '\n');
}

export async function getNextQuestion(role: UserRole, email: string, previousQuestion: string, answer: string): Promise<QuizQuestion | null | { passed: boolean, score: number, message?: string }> {
  const data = await callN8n({
    action: 'quiz_next',
    role,
    email,
    previous_question: previousQuestion,
    answer
  }, true);

  // If backend returns a result (e.g. { passed: true, score: 80 } or { Congrats: "..." })
  const resultItem = Array.isArray(data) ? data[0] : data;
  if (resultItem) {
    if (resultItem.Congrats) {
      // Parse score from "Your score - *73%*" if present, else default
      const scoreMatch = resultItem.Congrats.match(/(\d+)%/);
      const score = scoreMatch ? parseInt(scoreMatch[1]) : 0;
      return { passed: true, score, message: resultItem.Congrats };
    }
    if (typeof resultItem.passed === 'boolean') {
      return { passed: resultItem.passed, score: resultItem.score || 0 };
    }
  }

  // Reuse the quiz parsing logic for the new question
  const rawQuestions = data.questions || data.quiz || data.data || data.output || data;
  // Map same way as getQuizQuestions
  const parsed = typeof rawQuestions === 'string' ? JSON.parse(rawQuestions) : rawQuestions;
  const items = Array.isArray(parsed) ? parsed : (parsed.questions || []);

  if (items.length > 0) {
    const item = items[0]; // We expect 1 question
    const options = item.buttons?.map((b: any) => b.text) || item.options || [];

    let correct = item.correct_option || item.correct || "";
    if (correct.startsWith("Option ")) {
      const charCode = correct.split(" ")[1];
      const index = charCode.charCodeAt(0) - 65;
      if (index >= 0 && index < options.length) correct = options[index];
    }

    return {
      q: item.question_text || item.q || item.question,
      options,
      correct,
      currentScore: item.score || item.score_percentage || item.current_score
    };
  }

  return null; // No more questions or error
}

export async function getQuizQuestions(role: UserRole, topics: string[], email: string): Promise<QuizQuestion[]> {
  const data = await callN8n({
    action: 'quiz',
    role,
    topics,
    email
  }, true); // Pass true to expect a list

  const rawQuestions = data.questions || data.quiz || data.data || data.output || data;

  try {
    const parsed = typeof rawQuestions === 'string' ? JSON.parse(rawQuestions) : rawQuestions;
    const items = Array.isArray(parsed) ? parsed : (parsed.questions || []);

    return items.map((item: any) => {
      // Map n8n "buttons" structure to options strings
      const options = item.buttons?.map((b: any) => b.text) || item.options || [];

      // Map "Option A", "Option B" to the actual text content if needed
      let correct = item.correct_option || item.correct || "";
      if (correct.startsWith("Option ")) {
        const charCode = correct.split(" ")[1]; // "B"
        const index = charCode.charCodeAt(0) - 65; // 'A' is 65. So 'A' -> 0, 'B' -> 1
        if (index >= 0 && index < options.length) {
          correct = options[index];
        }
      }

      return {
        q: item.question_text || item.q || item.question,
        options,
        correct,
        currentScore: item.score || item.score_percentage || item.current_score
      };
    });
  } catch (e) {
    console.error("Failed to parse quiz questions from n8n", e);
    return [];
  }
}
