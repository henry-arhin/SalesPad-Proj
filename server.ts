import express, { Request, Response } from 'express';
import { v4 as uuidv4 } from 'uuid';

const app = express();
app.use(express.json());

// Types
interface Lead {
  id: string;
  name: string;
  email?: string;
  phone?: string;
  status: 'new' | 'contacted' | 'responded' | 'qualified';
  createdAt: Date;
}

interface Message {
  id: string;
  leadId: string;
  direction: 'outbound' | 'inbound';
  content: string;
  status: 'queued' | 'sent' | 'delivered' | 'failed';
  sentAt?: Date;
  createdAt: Date;
}

interface Job {
  id: string;
  leadId: string;
  type: 'send_message' | 'generate_reply';
  status: 'pending' | 'processing' | 'completed' | 'failed';
  attempts: number;
  maxAttempts: number;
  payload: any;
  error?: string;
  nextRetryAt?: Date;
  createdAt: Date;
}

interface Event {
  id: string;
  leadId: string;
  type: string;
  data: any;
  timestamp: Date;
}

// Storage (in-memory for prototype)
const leads: Map<string, Lead> = new Map();
const messages: Map<string, Message> = new Map();
const jobs: Map<string, Job> = new Map();
const events: Event[] = [];

// Helpers
function logEvent(leadId: string, type: string, data: any) {
  const event: Event = {
    id: uuidv4(),
    leadId,
    type,
    data,
    timestamp: new Date()
  };
  events.push(event);
  console.log(`[EVENT] ${type}:`, data);
}

function calculateRetryDelay(attempts: number): number {
  // Backoff: 1min, 5min, 15min, 1hr, 4hr
  const delays = [60000, 300000, 900000, 3600000, 14400000];
  return delays[Math.min(attempts, delays.length - 1)];
}

async function processJob(job: Job) {
  job.status = 'processing';
  job.attempts++;
  
  try {
    if (job.type === 'send_message') {
      await simulateMessageSend(job);
    } else if (job.type === 'generate_reply') {
      await generateAndSendReply(job);
    }
    
    job.status = 'completed';
    logEvent(job.leadId, 'job.completed', { jobId: job.id, type: job.type });
  } catch (error: any) {
    job.error = error.message;
    
    if (job.attempts >= job.maxAttempts) {
      job.status = 'failed';
      logEvent(job.leadId, 'job.failed', { jobId: job.id, error: error.message });
    } else {
      job.status = 'pending';
      job.nextRetryAt = new Date(Date.now() + calculateRetryDelay(job.attempts));
      logEvent(job.leadId, 'job.retry_scheduled', { 
        jobId: job.id, 
        attempt: job.attempts,
        nextRetry: job.nextRetryAt 
      });
      
      setTimeout(() => processJob(job), calculateRetryDelay(job.attempts));
    }
  }
}

async function simulateMessageSend(job: Job): Promise<void> {
  const { messageId } = job.payload;
  const message = messages.get(messageId);
  
  if (!message) throw new Error('Message not found');
  
  // Simulate network delay
  await new Promise(resolve => setTimeout(resolve, 1000));
  
  // Random failure for testing (10% chance)
  if (Math.random() < 0.1) {
    throw new Error('Temporary network error');
  }
  
  message.status = 'sent';
  message.sentAt = new Date();
  
  const lead = leads.get(message.leadId);
  if (lead) {
    lead.status = 'contacted';
  }
  
  logEvent(message.leadId, 'message.sent', { 
    messageId: message.id,
    content: message.content.substring(0, 50) + '...'
  });
}

async function generateAndSendReply(job: Job): Promise<void> {
  const { leadId, inboundMessage } = job.payload;
  
  await new Promise(resolve => setTimeout(resolve, 500));
  
  const reply = await generateReply(inboundMessage);
  
  const replyMessage: Message = {
    id: uuidv4(),
    leadId,
    direction: 'outbound',
    content: reply,
    status: 'queued',
    createdAt: new Date()
  };
  
  messages.set(replyMessage.id, replyMessage);
  
  const sendJob: Job = {
    id: uuidv4(),
    leadId,
    type: 'send_message',
    status: 'pending',
    attempts: 0,
    maxAttempts: 5,
    payload: { messageId: replyMessage.id },
    createdAt: new Date()
  };
  
  jobs.set(sendJob.id, sendJob);
  logEvent(leadId, 'ai.reply_generated', { content: reply.substring(0, 50) + '...' });
  
  setTimeout(() => processJob(sendJob), 100);
}

async function generateReply(inboundMessage: string): Promise<string> {
  // Mock reply generation - replace with actual AI service later
  const responses = [
    `Thanks for your message! I'd love to learn more about your needs. Would you be open to a quick 15-minute call this week?`,
    `I appreciate you getting back to me. Based on what you mentioned, I think our solution could really help. Can we schedule a demo?`,
    `Great question! Let me share some details. ${inboundMessage.includes('price') ? 'Our pricing is flexible based on your team size.' : 'Our platform can handle that use case.'} When would be a good time to discuss further?`,
    `Thanks for your interest! I'd be happy to answer any questions. What's the best way to reach you for a quick chat?`
  ];
  
  return responses[Math.floor(Math.random() * responses.length)];
}

// API Routes
app.post('/lead', (req: Request, res: Response) => {
  const { name, email, phone } = req.body;
  
  if (!name) {
    return res.status(400).json({ error: 'Name is required' });
  }
  
  if (!email && !phone) {
    return res.status(400).json({ error: 'Email or phone is required' });
  }
  
  const lead: Lead = {
    id: uuidv4(),
    name,
    email,
    phone,
    status: 'new',
    createdAt: new Date()
  };
  
  leads.set(lead.id, lead);
  logEvent(lead.id, 'lead.created', { name, email, phone });
  
  res.status(201).json({ 
    success: true, 
    lead 
  });
});

app.post('/send', (req: Request, res: Response) => {
  const { leadId, content } = req.body;
  
  if (!leadId || !content) {
    return res.status(400).json({ error: 'leadId and content are required' });
  }
  
  const lead = leads.get(leadId);
  if (!lead) {
    return res.status(404).json({ error: 'Lead not found' });
  }
  
  const message: Message = {
    id: uuidv4(),
    leadId,
    direction: 'outbound',
    content,
    status: 'queued',
    createdAt: new Date()
  };
  
  messages.set(message.id, message);
  
  const job: Job = {
    id: uuidv4(),
    leadId,
    type: 'send_message',
    status: 'pending',
    attempts: 0,
    maxAttempts: 5,
    payload: { messageId: message.id },
    createdAt: new Date()
  };
  
  jobs.set(job.id, job);
  logEvent(leadId, 'message.queued', { messageId: message.id });
  
  setTimeout(() => processJob(job), 100);
  
  res.json({ 
    success: true, 
    message,
    job 
  });
});

app.post('/reply', (req: Request, res: Response) => {
  const { leadId, content } = req.body;
  
  if (!leadId || !content) {
    return res.status(400).json({ error: 'leadId and content are required' });
  }
  
  const lead = leads.get(leadId);
  if (!lead) {
    return res.status(404).json({ error: 'Lead not found' });
  }
  
  const inboundMessage: Message = {
    id: uuidv4(),
    leadId,
    direction: 'inbound',
    content,
    status: 'delivered',
    sentAt: new Date(),
    createdAt: new Date()
  };
  
  messages.set(inboundMessage.id, inboundMessage);
  lead.status = 'responded';
  
  logEvent(leadId, 'reply.received', { content: content.substring(0, 50) + '...' });
  
  res.json({ 
    success: true, 
    message: inboundMessage 
  });
});

app.post('/ai/reply', (req: Request, res: Response) => {
  const { leadId, inboundMessage } = req.body;
  
  if (!leadId || !inboundMessage) {
    return res.status(400).json({ error: 'leadId and inboundMessage are required' });
  }
  
  const lead = leads.get(leadId);
  if (!lead) {
    return res.status(404).json({ error: 'Lead not found' });
  }
  
  const job: Job = {
    id: uuidv4(),
    leadId,
    type: 'generate_reply',
    status: 'pending',
    attempts: 0,
    maxAttempts: 3,
    payload: { inboundMessage },
    createdAt: new Date()
  };
  
  jobs.set(job.id, job);
  logEvent(leadId, 'ai.reply_queued', {});
  
  setTimeout(() => processJob(job), 100);
  
  res.json({ 
    success: true, 
    job 
  });
});

app.get('/lead/:id', (req: Request, res: Response) => {
  const { id } = req.params;
  
  const lead = leads.get(id);
  if (!lead) {
    return res.status(404).json({ error: 'Lead not found' });
  }
  
  const leadMessages = Array.from(messages.values())
    .filter(m => m.leadId === id)
    .sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime());
  
  const leadJobs = Array.from(jobs.values())
    .filter(j => j.leadId === id)
    .sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime());
  
  const leadEvents = events
    .filter(e => e.leadId === id)
    .sort((a, b) => a.timestamp.getTime() - b.timestamp.getTime());
  
  res.json({
    lead,
    messages: leadMessages,
    jobs: leadJobs,
    events: leadEvents,
    stats: {
      totalMessages: leadMessages.length,
      outboundMessages: leadMessages.filter(m => m.direction === 'outbound').length,
      inboundMessages: leadMessages.filter(m => m.direction === 'inbound').length,
      completedJobs: leadJobs.filter(j => j.status === 'completed').length,
      failedJobs: leadJobs.filter(j => j.status === 'failed').length
    }
  });
});

// Start server
const PORT = process.env.PORT || 3000;

app.listen(PORT, () => {
  console.log(`🚀 SalesPad API running on http://localhost:${PORT}`);
  console.log('\nAvailable endpoints:');
  console.log('  POST /lead          - Create a lead');
  console.log('  POST /send          - Queue outbound message');
  console.log('  POST /reply         - Simulate prospect reply');
  console.log('  POST /ai/reply      - Generate AI response');
  console.log('  GET  /lead/:id      - Get lead details\n');
});

