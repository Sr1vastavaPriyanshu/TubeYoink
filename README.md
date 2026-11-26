# Clipnest

A small FastAPI + plain HTML/CSS/JS app for looking up YouTube video details and selecting an available format. Use it only for content you are permitted to access and download, and respect YouTube's Terms of Service.

## Run locally

1. Install Python 3.12 and ffmpeg, then open a terminal in this project folder.
2. Create and activate a virtual environment:

   ```powershell
   py -3.12 -m venv .venv
   .\.venv\Scripts\Activate.ps1
   ```

3. Install dependencies:

   ```powershell
   python -m pip install -r requirements.txt
   ```

4. Start the server:

   ```powershell
   uvicorn backend.app:app --reload
   ```

5. Open <http://127.0.0.1:8000>. The health check is at `/health`.

## Deploy to Render

1. Push this project to a GitHub repository.
2. In Render, choose **New → Blueprint**, connect the repository, and apply the included `render.yaml`. It creates a free Docker web service.
3. Wait for the first deployment, then open the service URL and check `/health`.
4. Redeploy after pushing changes. Free services may sleep when idle and take a little while to wake.

## Keep yt-dlp current

YouTube changes frequently and can break extraction without notice. Before deploying, update `yt-dlp` in `requirements.txt` to a recent release (or run `python -m pip install -U yt-dlp` locally), test a video, and redeploy. Rebuild the Docker image to apply dependency updates.

## Optional cookies workaround

If yt-dlp cannot access a video that you are authorized to view, you can optionally provide a cookies file with `YT_COOKIES_FILE` pointing to its path. Keep the file private and out of version control; never upload or commit personal browser cookies. In Docker/Render, make the file available securely and set the environment variable to its container path. Do not share the cookies file.

## Limits and notes

- Only `youtube.com` / `youtu.be` video URLs are accepted; playlists are rejected.
- Metadata and conversion requests are rate limited to 10 requests per IP per minute.
- Server-side conversion is limited to 30 minutes and 500 MB. Progressive video streams redirect to the source stream.
- `frontend/assets/chibi-dev.png` is optional; the construction pages show a fallback emoji if the image is not present.
- Replace `FORMSPREE_ID` on the contact page before relying on its form. Fill in the TODO items on the pages that are still under construction.
