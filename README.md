# Reddit Title Fetcher

A minimal full-stack web app to fetch Reddit post titles from multiple subreddits.

## Setup

1. Install dependencies:
```bash
npm install
```

2. Create a `.env` file in the root directory with your Reddit API credentials:
```
CLIENT_ID=your_client_id
CLIENT_SECRET=your_client_secret
USERNAME=your_reddit_username
PASSWORD=your_reddit_password
```

To get Reddit API credentials:
- Go to https://www.reddit.com/prefs/apps
- Click "create another app..." or "create app"
- Choose "script" as the app type
- Fill in the name and redirect URI (can be http://localhost)
- Copy the client ID (under the app name) and secret

3. Start the server:
```bash
npm start
```

4. Open your browser and navigate to `http://localhost:3000`

## Usage

1. Type a subreddit name in the input field
2. Enter the number of posts to fetch
3. Select a time range (day, week, month, year, all)
4. Click "+ Add Subreddit" to add it to the list
5. Repeat steps 1-4 for additional subreddits
6. Click "Fetch Titles" to retrieve post titles
7. Click "Save titles.txt" to download the results as a text file

## Deployment (Free Hosting)

### Option 1: Render.com (Recommended - Easiest)

1. **Create a GitHub repository:**
   - Go to https://github.com and create a new repository
   - Push your code:
     ```bash
     git init
     git add .
     git commit -m "Initial commit"
     git remote add origin https://github.com/YOUR_USERNAME/YOUR_REPO.git
     git push -u origin main
     ```

2. **Deploy on Render:**
   - Go to https://render.com and sign up (free with GitHub)
   - Click "New +" → "Web Service"
   - Connect your GitHub repository
   - Configure:
     - **Name:** redit-fetcher (or any name)
     - **Environment:** Node
     - **Build Command:** `npm install`
     - **Start Command:** `npm start`
     - **Plan:** Free

3. **Add Environment Variables:**
   - In Render dashboard, go to "Environment"
   - Add these variables:
     - `CLIENT_ID` = your Reddit client ID
     - `CLIENT_SECRET` = your Reddit client secret
     - `USERNAME` = your Reddit username
     - `PASSWORD` = your Reddit password
     - `PORT` = (optional, Render sets this automatically)
     - `GROK_API_KEY` = (optional, if using Grok AI)

4. **Deploy:** Click "Create Web Service" and wait for deployment

5. **Access:** Your app will be available at `https://your-app-name.onrender.com`

**Note:** Free tier on Render spins down after 15 minutes of inactivity. First request may take 30-50 seconds.

### Option 2: Railway.app

1. Go to https://railway.app and sign up (free with GitHub)
2. Click "New Project" → "Deploy from GitHub repo"
3. Select your repository
4. Add environment variables (same as Render)
5. Railway will auto-deploy

### Option 3: Fly.io

1. Install Fly CLI: `curl -L https://fly.io/install.sh | sh`
2. Sign up: `fly auth signup`
3. Initialize: `fly launch` in your project directory
4. Add secrets: `fly secrets set CLIENT_ID=xxx CLIENT_SECRET=xxx USERNAME=xxx PASSWORD=xxx`
5. Deploy: `fly deploy`

### Option 4: Vercel (Requires configuration)

1. Install Vercel CLI: `npm i -g vercel`
2. Create `vercel.json`:
   ```json
   {
     "version": 2,
     "builds": [
       {
         "src": "server.js",
         "use": "@vercel/node"
       }
     ],
     "routes": [
       {
         "src": "/api/(.*)",
         "dest": "server.js"
       },
       {
         "src": "/(.*)",
         "dest": "public/$1"
       }
     ]
   }
   ```
3. Deploy: `vercel`
4. Add environment variables in Vercel dashboard

### Important Notes:

- **Never commit `.env` file** - It's already in `.gitignore`
- All free hosting services have limitations (sleep time, request limits)
- For production use, consider upgrading to a paid plan
- Keep your Reddit API credentials secure
