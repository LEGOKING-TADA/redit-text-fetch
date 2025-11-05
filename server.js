const express = require('express');
const snoowrap = require('snoowrap');
const axios = require('axios');
const path = require('path');
require('dotenv').config();

const app = express();
const PORT = process.env.PORT || 3000;

// Middleware
app.use(express.json());

// API routes must be defined before static files
// (Static files middleware will be added after API routes)

// Validate credentials
const requiredCredentials = ['CLIENT_ID', 'CLIENT_SECRET', 'USERNAME', 'PASSWORD'];
const missingCredentials = requiredCredentials.filter(key => !process.env[key] || process.env[key].trim() === '');

if (missingCredentials.length > 0) {
  console.error('Error: Missing required Reddit API credentials in .env file:');
  missingCredentials.forEach(key => console.error(`  - ${key}`));
  console.error('\nPlease create a .env file with your Reddit API credentials.');
  console.error('See README.md for instructions on how to get Reddit API credentials.');
  process.exit(1);
}

// Initialize snoowrap client
const r = new snoowrap({
  userAgent: 'redit-subreddit-fetcher',
  clientId: process.env.CLIENT_ID,
  clientSecret: process.env.CLIENT_SECRET,
  username: process.env.USERNAME,
  password: process.env.PASSWORD
});

// Time range mapping
const timeRangeMap = {
  'day': 'day',
  'week': 'week',
  'month': 'month',
  'year': 'year',
  'all': 'all'
};

// Grok AI rephrase function
async function rephraseWithGrok(text, style = null) {
  try {
    const grokApiKey = process.env.GROK_API_KEY;
    if (!grokApiKey || grokApiKey.trim() === '') {
      console.warn('GROK_API_KEY not found or empty, skipping rephrase');
      return text;
    }

    // Using xAI Grok API (OpenAI-compatible format)
    // Try different model names if one doesn't work
    const models = ['grok-beta', 'grok-2', 'grok'];
    let lastError = null;
    
    for (const model of models) {
      try {
        const response = await axios.post(
          'https://api.x.ai/v1/chat/completions',
          {
            model: model,
            messages: [
              {
                role: 'system',
                content: 'You are a professional text rephrasing assistant. Your ONLY job is to rewrite text using completely different words, synonyms, and sentence structure while preserving the exact meaning. IMPORTANT: You must NEVER return the original text - always provide a rephrased version with different wording.'
              },
              {
                role: 'user',
                content: style 
                  ? `Rephrase this text using DIFFERENT words and sentence structure. Do NOT copy the original - rewrite it completely.\n\nStyle instructions: ${style}\n\nOriginal text: "${text}"\n\nYour rephrased version (following the style instructions, must be different words):`
                  : `Rephrase this text using DIFFERENT words and sentence structure. Do NOT copy the original - rewrite it completely:\n\n"${text}"\n\nYour rephrased version (must be different words):`
              }
            ],
            max_tokens: 300,
            temperature: 1.0
          },
          {
            headers: {
              'Authorization': `Bearer ${grokApiKey}`,
              'Content-Type': 'application/json'
            },
            timeout: 15000
          }
        );

        // Check response structure
        if (!response.data || !response.data.choices || !response.data.choices[0]) {
          throw new Error('Invalid response structure');
        }

        const rephrasedText = response.data.choices[0].message.content.trim();
        
        console.log(`[DEBUG] Raw response from ${model}:`, JSON.stringify(rephrasedText));
        
        // Remove quotes if present
        let cleaned = rephrasedText.replace(/^["']|["']$/g, '').trim();
        
        // Remove common prefixes that Grok might add
        cleaned = cleaned.replace(/^(Rephrased|Here's|Here is|The rephrased version is):\s*/i, '').trim();
        
        // If rephrased text is same as original or empty, try next model
        if (cleaned.toLowerCase() === text.toLowerCase() || cleaned === '' || cleaned.length < 3) {
          console.warn(`[DEBUG] Rephrased text is same as original or too short. Original: "${text.substring(0, 50)}..." -> Rephrased: "${cleaned.substring(0, 50)}..."`);
          throw new Error('Rephrased text is same as original');
        }
        
        console.log(`[SUCCESS Model: ${model}] Original: "${text.substring(0, 50)}..." -> Rephrased: "${cleaned.substring(0, 50)}..."`);
        return cleaned;
      } catch (error) {
        lastError = error;
        console.warn(`Model ${model} failed:`, error.response?.status || error.message);
        continue; // Try next model
      }
    }
    
    // If all models failed, throw the last error
    throw lastError || new Error('All models failed');
  } catch (error) {
    console.error('Error rephrasing with Grok:', error.response?.data || error.message);
    if (error.response?.status === 401) {
      console.error('Invalid API key or unauthorized access');
    } else if (error.response?.status === 404) {
      console.error('API endpoint not found - check model name');
    } else if (error.response?.status) {
      console.error(`API Error ${error.response.status}:`, error.response.data);
    }
    
    // Fallback: return a simple rephrased version
    console.log('Using fallback rephrase method');
    return simpleRephrase(text);
  }
}

// Simple fallback rephrase function
function simpleRephrase(text) {
  // If Grok fails, return a slightly modified version
  // This is a basic fallback - not as good as AI but better than nothing
  try {
    // Add prefix to indicate it's a fallback
    return `[Fallback] ${text}`;
  } catch (e) {
    return text;
  }
}

// Test endpoint for Grok API
app.post('/api/test-grok', async (req, res) => {
  try {
    const { text } = req.body;
    if (!text) {
      return res.status(400).json({ error: 'Text is required' });
    }
    
    const rephrased = await rephraseWithGrok(text);
    res.json({ 
      original: text, 
      rephrased: rephrased,
      isSame: text === rephrased
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// API endpoint to fetch titles
app.post('/api/fetch-titles', async (req, res) => {
  try {
    const { subreddits, numPosts, timeRange } = req.body;

    if (!subreddits || !Array.isArray(subreddits) || subreddits.length === 0) {
      return res.status(400).json({ error: 'Subreddits array is required' });
    }

    if (!numPosts || numPosts < 1) {
      return res.status(400).json({ error: 'Number of posts must be at least 1' });
    }

    const timeRangeParam = timeRangeMap[timeRange] || 'all';
    const results = {};

    // Fetch posts from each subreddit
    for (const subreddit of subreddits) {
      try {
        const posts = await r.getSubreddit(subreddit).getTop({
          time: timeRangeParam,
          limit: numPosts
        });

        const titles = posts.map(post => post.title);
        results[subreddit] = titles;
      } catch (error) {
        console.error(`Error fetching from ${subreddit}:`, error.message);
        results[subreddit] = [`Error: ${error.message}`];
      }
    }

    res.json(results);
  } catch (error) {
    console.error('Error in /api/fetch-titles:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// API endpoint to rephrase titles with Grok AI (with streaming progress)
app.post('/api/rephrase-titles', async (req, res) => {
  try {
    const { titles, style } = req.body;

    if (!titles || !Array.isArray(titles) || titles.length === 0) {
      return res.status(400).json({ error: 'Titles array is required' });
    }

    // Set headers for Server-Sent Events
    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache');
    res.setHeader('Connection', 'keep-alive');

    const rephrasedTitles = [];
    const totalTitles = titles.length;
    console.log(`Rephrasing ${totalTitles} titles with Grok AI${style ? ` (Style: ${style})` : ''}...`);
    
    // Send initial progress
    res.write(`data: ${JSON.stringify({ type: 'progress', current: 0, total: totalTitles, percentage: 0 })}\n\n`);
    
    for (let i = 0; i < titles.length; i++) {
      const original = titles[i];
      console.log(`Processing title ${i + 1}/${totalTitles}: "${original.substring(0, 50)}..."`);
      
      try {
        const rephrased = await rephraseWithGrok(original, style);
        
        // If rephrased is same as original, indicate it failed
        if (rephrased === original) {
          console.warn(`Warning: Title ${i + 1} was not rephrased (same as original)`);
        }
        
        rephrasedTitles.push({
          original: original,
          rephrased: rephrased
        });
        
        // Send progress update
        const current = i + 1;
        const percentage = Math.round((current / totalTitles) * 100);
        res.write(`data: ${JSON.stringify({ type: 'progress', current: current, total: totalTitles, percentage: percentage })}\n\n`);
      } catch (error) {
        console.error(`Error rephrasing title ${i + 1}:`, error.message);
        // On error, use original text as fallback
        rephrasedTitles.push({
          original: original,
          rephrased: original
        });
        
        const current = i + 1;
        const percentage = Math.round((current / totalTitles) * 100);
        res.write(`data: ${JSON.stringify({ type: 'progress', current: current, total: totalTitles, percentage: percentage })}\n\n`);
      }
      
      // Small delay to avoid rate limiting
      await new Promise(resolve => setTimeout(resolve, 200));
    }

    // Send final result
    res.write(`data: ${JSON.stringify({ type: 'complete', data: rephrasedTitles })}\n\n`);
    res.end();
  } catch (error) {
    console.error('Error in /api/rephrase-titles:', error);
    res.write(`data: ${JSON.stringify({ type: 'error', error: error.message })}\n\n`);
    res.end();
  }
});

// API endpoint to rephrase a single title
app.post('/api/rephrase-single', async (req, res) => {
  try {
    const { title, style } = req.body;

    if (!title || typeof title !== 'string') {
      return res.status(400).json({ error: 'Title is required' });
    }

    console.log(`Rephrasing single title with Grok AI${style ? ` (Style: ${style})` : ''}...`);
    const rephrased = await rephraseWithGrok(title, style);
    
    res.json({
      original: title,
      rephrased: rephrased
    });
  } catch (error) {
    console.error('Error in /api/rephrase-single:', error);
    res.status(500).json({ 
      error: 'Internal server error',
      message: error.message 
    });
  }
});

// Static files middleware (after API routes)
app.use(express.static('public'));

// Start server
app.listen(PORT, () => {
  console.log(`Server running on http://localhost:${PORT}`);
  console.log('Available endpoints:');
  console.log('  POST /api/fetch-titles');
  console.log('  POST /api/rephrase-titles');
  console.log('  POST /api/rephrase-single');
  console.log('  POST /api/test-grok');
});

