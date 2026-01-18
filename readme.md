# SalesPad Backend Prototype

A simplified demonstration of SalesPad's core backend architecture for AI-powered sales automation.

## Quick Start

### Installation

```bash
npm install express uuid
npm install -D @types/express @types/node typescript ts-node
```

### Running the Server

```bash
# With TypeScript
npx ts-node server.ts

# Or compile first
npx tsc server.ts
node server.js
```

Server will start on `http://localhost:3000`

## API Testing Guide

### 1. Create a Lead

```bash
curl -X POST http://localhost:3000/lead \
  -H "Content-Type: application/json" \
  -d '{
    "name": "Sarah Chen",
    "email": "sarah.chen@techcorp.com",
    "phone": "+1-555-0123"
  }'
```

**Response:**
```json
{
  "success": true,
  "lead": {
    "id": "abc-123-def",
    "name": "Sarah Chen",
    "email": "sarah.chen@techcorp.com",
    "status": "new",
    "createdAt": "2026-01-15T10:30:00Z"
  }
}
```

### 2. Send Outbound Message

```bash
curl -X POST http://localhost:3000/send \
  -H "Content-Type: application/json" \
  -d '{
    "leadId": "abc-123-def",
    "content": "Hi Sarah, I noticed TechCorp is expanding into AI. Would love to show you how SalesPad can 3x your outbound efficiency. Open to a quick chat?"
  }'
```

**What happens:**
- Message is queued
- Job is created with retry logic
- After ~1 second, message is "sent" (simulated)
- Lead status updates to "contacted"
- All events are logged

### 3. Simulate Prospect Reply

```bash
curl -X POST http://localhost:3000/reply \
  -H "Content-Type: application/json" \
  -d '{
    "leadId": "abc-123-def",
    "content": "Interesting! What kind of results are your customers seeing? And what does pricing look like?"
  }'
```

**What happens:**
- Inbound message is stored
- Lead status changes to "responded"
- Event logged

### 4. Generate AI Reply

```bash
curl -X POST http://localhost:3000/ai/reply \
  -H "Content-Type: application/json" \
  -d '{
    "leadId": "abc-123-def",
    "inboundMessage": "Interesting! What kind of results are your customers seeing?"
  }'
```

**What happens:**
- AI generates contextual reply (mocked)
- New outbound message is created
- Message is automatically queued and sent
- Multiple events logged throughout

### 5. Get Lead Details

```bash
curl http://localhost:3000/lead/abc-123-def
```

**Response includes:**
- Lead information
- All messages (inbound & outbound)
- Job history with retry attempts
- Complete event timeline
- Summary statistics

## Architecture Highlights

### Retry Logic
Jobs automatically retry with exponential backoff:
- Attempt 1: 1 minute
- Attempt 2: 5 minutes
- Attempt 3: 15 minutes
- Attempt 4: 1 hour
- Attempt 5: 4 hours (final attempt)

After 5 failures, the job is marked as permanently failed.

### Event Logging
Every action is logged:
- `lead.created`
- `message.queued`
- `message.sent`
- `reply.received`
- `ai.reply_generated`
- `ai.reply_sent`
- `job.completed`
- `job.failed`
- `job.retry_scheduled`

### Status Flow

**Lead Statuses:**
```
new → contacted → responded → qualified
```

**Message Statuses:**
```
queued → sent → delivered (or failed)
```

**Job Statuses:**
```
pending → processing → completed (or failed with retries)
```

## Code Structure

```
server.ts
├── Data Structures (interfaces)
├── In-Memory Storage (Maps)
├── Helper Functions
│   ├── logEvent()
│   ├── calculateRetryDelay()
│   ├── processJob()
│   ├── simulateMessageSend()
│   └── generateAIReply()
└── API Endpoints
    ├── POST /lead
    ├── POST /send
    ├── POST /reply
    ├── POST /ai/reply
    └── GET /lead/:id
```

## Production Considerations

**What's Missing (intentionally simplified):**
- Real database (using in-memory Maps)
- Actual job queue (using setTimeout)
- Real AI integration (using mock responses)
- Authentication
- Rate limiting
- Webhook signature verification
- Proper error handling & validation

**What Would Be Added Next:**
1. PostgreSQL + TypeORM/Prisma
2. Bull queue with Redis
3. OpenAI API integration
4. Channel adapters (Email, WhatsApp, etc.)
5. WebSocket for real-time updates
6. Monitoring & alerting

## Testing the Retry Logic

The code includes a 10% random failure rate on message sends. Run the send endpoint multiple times to see retries in action:

```bash
# Watch the console logs to see:
# - Initial failure
# - Retry scheduled
# - Exponential backoff delays
# - Eventually succeeds or fails after 5 attempts
```

## Key Design Decisions

1. **Adapter Pattern for Channels**: Each channel (Email, WhatsApp, etc.) implements the same interface, making it trivial to add new channels

2. **Event-Driven Architecture**: Loose coupling between components. Anyone can listen to events without tight dependencies

3. **Job Queue with Retries**: Handles temporary failures gracefully with exponential backoff

4. **Flexible Metadata Storage**: JSONB fields allow channel-specific data without schema changes

5. **Simple State Machine**: Clear status progressions make the system predictable and debuggable

## Notes

This is a **prototype** demonstrating core concepts, not production code. It shows:
- How the system handles lead lifecycle
- Message queuing and retry logic
- AI reply generation flow
- Event logging and observability

The real system would have proper persistence, authentication, monitoring, and all the production concerns you'd expect.