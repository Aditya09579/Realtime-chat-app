const express = require('express');
const http = require('http');
const socketIo = require('socket.io');
const cors = require('cors');

const app = express();
const server = http.createServer(app);
const io = socketIo(server, {
  cors: {
    origin: "*",
    methods: ["GET", "POST"]
  }
});

// Middleware
app.use(cors());
app.use(express.json());

// Store users and messages
let users = [];
let messages = [];

// SIMPLE AI FUNCTION (No external API for now)
function analyzeMessageWithAI(messageText) {
  console.log('🤖 AI Analyzing message:', messageText);
  
  // Simple rule-based AI for testing
  const analysis = {
    intent: "general",
    urgency: "low",
    sentiment: "neutral",
    entities: {
      people: [],
      dates: [],
      amounts: [],
      projects: []
    }
  };

  // Simple keyword matching
  const text = messageText.toLowerCase();
  
  if (text.includes('task') || text.includes('need to') || text.includes('should')) {
    analysis.intent = "task_creation";
  }
  
  if (text.includes('budget') || text.includes('$') || text.includes('money')) {
    analysis.intent = "budget_update";
  }
  
  if (text.includes('delay') || text.includes('problem') || text.includes('issue')) {
    analysis.intent = "risk_alert";
    analysis.urgency = "high";
  }
  
  if (text.includes('finished') || text.includes('completed') || text.includes('done')) {
    analysis.intent = "status_report";
    analysis.sentiment = "positive";
  }
  
  if (text.includes('not happy') || text.includes('angry') || text.includes('frustrated')) {
    analysis.sentiment = "negative";
  }

  console.log('🤖 AI Analysis Result:', analysis);
  return analysis;
}

// Socket.io Connection Handling
io.on('connection', (socket) => {
  console.log('✅ New user connected:', socket.id);

  // User joins the chat
  socket.on('user_join', (userData) => {
    console.log('👤 User join attempt:', userData);
    
    // Validate username
    const username = userData.username?.trim() || 'Unknown';
    
    const user = {
      id: socket.id,
      username: username,
      avatar: `https://ui-avatars.com/api/?name=${username}&background=random`,
      status: 'online'
    };
    
    // Check if username already exists
    const existingUser = users.find(u => u.username === username);
    if (existingUser) {
      socket.emit('join_error', { message: 'Username already taken' });
      return;
    }
    
    users.push(user);
    socket.username = username;
    
    console.log('✅ User joined successfully:', username);
    console.log('📊 Total users online:', users.length);
    
    // Notify all users about new connection
    io.emit('users_update', users);
    io.emit('message', {
      id: Date.now().toString(),
      type: 'system',
      username: 'System',
      text: `${username} joined the chat`,
      timestamp: new Date().toISOString()
    });
    
    // Send chat history to new user
    socket.emit('chat_history', messages);
    socket.emit('join_success', { username: username });
  });

  // Handle new message
  socket.on('send_message', async (messageData) => {
    console.log('💬 New message from:', socket.username);
    console.log('📝 Message content:', messageData.text);
    
    // Validate message
    if (!messageData.text?.trim()) {
      socket.emit('message_error', { message: 'Message cannot be empty' });
      return;
    }

    const message = {
      id: Date.now().toString(),
      username: socket.username || 'Unknown',
      text: messageData.text.trim(),
      timestamp: new Date().toISOString(),
      type: 'user'
    };
    
    messages.push(message);
    
    // Keep only last 100 messages to prevent memory issues
    if (messages.length > 100) {
      messages = messages.slice(-50);
    }
    
    // Broadcast to all users
    io.emit('new_message', message);
    console.log('📢 Message broadcasted to all users');

    // AI ANALYSIS - SIMPLE VERSION (Always runs)
    console.log('🚀 STARTING AI ANALYSIS...');
    const aiAnalysis = analyzeMessageWithAI(messageData.text);
    
    // Send AI analysis back to all users
    io.emit('ai_analysis', {
      messageId: message.id,
      analysis: aiAnalysis,
      timestamp: new Date().toISOString()
    });
    console.log('📤 AI Analysis sent to frontend');

    // AI Responses based on analysis
    if (aiAnalysis.intent === 'task_creation') {
      const taskMessage = {
        id: Date.now().toString() + '-ai',
        username: 'AI Assistant',
        text: `📋 I detected a new task: "${messageData.text}"`,
        timestamp: new Date().toISOString(),
        type: 'ai'
      };
      messages.push(taskMessage);
      io.emit('new_message', taskMessage);
      console.log('🤖 AI Task detection message sent');
    }

    if (aiAnalysis.intent === 'risk_alert') {
      const alertMessage = {
        id: Date.now().toString() + '-alert',
        username: 'AI Assistant',
        text: `🚨 Urgent issue detected!`,
        timestamp: new Date().toISOString(),
        type: 'ai'
      };
      messages.push(alertMessage);
      io.emit('new_message', alertMessage);
      console.log('🤖 AI Alert message sent');
    }

    if (aiAnalysis.intent === 'budget_update') {
      const budgetMessage = {
        id: Date.now().toString() + '-budget',
        username: 'AI Assistant',
        text: `💰 Budget-related message detected`,
        timestamp: new Date().toISOString(),
        type: 'ai'
      };
      messages.push(budgetMessage);
      io.emit('new_message', budgetMessage);
      console.log('🤖 AI Budget message sent');
    }

  });

  // Handle typing indicator
  socket.on('typing_start', () => {
    if (socket.username) {
      socket.broadcast.emit('user_typing', {
        username: socket.username,
        isTyping: true
      });
    }
  });

  socket.on('typing_stop', () => {
    if (socket.username) {
      socket.broadcast.emit('user_typing', {
        username: socket.username,
        isTyping: false
      });
    }
  });

  // Handle user disconnect
  socket.on('disconnect', () => {
    console.log('❌ User disconnected:', socket.id);
    
    const userIndex = users.findIndex(user => user.id === socket.id);
    if (userIndex > -1) {
      const disconnectedUser = users[userIndex];
      users.splice(userIndex, 1);
      
      console.log('📊 Users remaining:', users.length);
      
      io.emit('users_update', users);
      io.emit('message', {
        id: Date.now().toString(),
        type: 'system',
        username: 'System',
        text: `${disconnectedUser.username} left the chat`,
        timestamp: new Date().toISOString()
      });
    }
  });
});

// API Routes
app.get('/api/health', (req, res) => {
  res.json({ 
    status: 'Server is running', 
    users: users.length,
    messages: messages.length,
    uptime: process.uptime()
  });
});

// Test AI Analysis Endpoint
app.post('/api/analyze-test', (req, res) => {
  const { message } = req.body;
  console.log('🧪 Testing AI with message:', message);
  
  const analysis = analyzeMessageWithAI(message);
  res.json({
    original_message: message,
    ai_analysis: analysis
  });
});

app.get('/api/users', (req, res) => {
  res.json({
    totalUsers: users.length,
    users: users.map(user => ({
      username: user.username,
      status: user.status
    }))
  });
});

app.get('/api/messages', (req, res) => {
  res.json({
    totalMessages: messages.length,
    messages: messages.slice(-20)
  });
});

const PORT = process.env.PORT || 5000;
server.listen(PORT, () => {
  console.log('🚀 AI Chat Server started successfully!');
  console.log('🤖 SIMPLE AI ACTIVATED (Rule-based)');
  console.log(`📍 Backend running on: http://localhost:${PORT}`);
  console.log(`🧪 Test AI: http://localhost:${PORT}/api/analyze-test`);
  console.log('─────────────────────────────────────');
  console.log('💡 TEST MESSAGES TO TRY:');
  console.log('   - "We need to create a new task"');
  console.log('   - "Budget is $5000"');
  console.log('   - "We have a delay in the project"');
  console.log('   - "Task completed successfully"');
});