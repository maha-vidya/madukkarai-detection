# Astro Guardian

Create a modern, premium-quality AI web application called **ASTROX AI Drone Detection Dashboard**.

The application is a responsive React + Vite + TypeScript + Tailwind CSS frontend with a futuristic aerospace-inspired UI. Use clean glassmorphism, smooth animations, rounded cards, modern typography, and a dark theme with blue/cyan accent colors (#3B82F6, #06B6D4). The design should look comparable to Tesla, Palantir, OpenAI, or military command center dashboards.

The application must be fully responsive for desktop, tablet, and mobile.

----------------------------------------------------

MAIN LAYOUT

----------------------------------------------------

Create a professional dashboard layout containing:

• Left collapsible sidebar

• Top navigation bar

• Main dashboard content

• Notification area

• User profile section

• Theme switch (Dark/Light)

• Settings panel

----------------------------------------------------

SIDEBAR

----------------------------------------------------

Include the following navigation items with modern icons:

🏠 Dashboard

📷 Image Detection

🎥 Video Detection

📹 Live Webcam

🛰 Live Drone Monitoring

📊 Analytics

📜 Detection History

📁 Saved Results

⚙ Settings

❓ Help

----------------------------------------------------

TOP NAVBAR

----------------------------------------------------

Top navbar should contain:

Project logo

Project title:

ASTROX AI Drone Detection

Search bar

Notification icon

Profile avatar

Current model status

Current backend status

GPU status indicator

Current FPS indicator

----------------------------------------------------

HOME DASHBOARD

----------------------------------------------------

The dashboard should have beautiful statistic cards.

Cards include:

Total Detections

Today's Detections

Active Camera

Objects Detected

Average Confidence

Current FPS

Model Version

Inference Time

GPU Usage

CPU Usage

Memory Usage

Each card should have an icon and animated counters.

----------------------------------------------------

LIVE WEBCAM PAGE

----------------------------------------------------

This is the most important page.

Create a professional webcam detection interface.

Layout:

Large live camera feed

Start Camera button

Stop Camera button

Capture Frame

Record Video

Fullscreen

Screenshot

Pause Detection

Resume Detection

Camera Selection

Resolution Selection

Confidence Slider

IOU Slider

Show Bounding Boxes toggle

Show Labels toggle

Show Confidence toggle

Night Mode toggle

Display:

FPS

Latency

Inference Time

Resolution

Backend Status

Model Status

Connection Status

GPU Usage

Below the webcam show:

Detected Objects table

Columns:

Class

Confidence

Time

Bounding Box

Color

Sort by confidence

Filter by class

Search

Download detections

Clear detections

----------------------------------------------------

IMAGE DETECTION PAGE

----------------------------------------------------

Allow:

Drag & Drop upload

Browse Image

Paste Image

Preview uploaded image

Run Detection button

Reset button

Download Result

Compare Before/After slider

Detected object list

Bounding boxes

Confidence values

Object count

Detection summary

----------------------------------------------------

VIDEO DETECTION PAGE

----------------------------------------------------

Allow uploading:

MP4

AVI

MOV

MKV

Features:

Video preview

Play

Pause

Seek

Progress bar

Run Detection

Download processed video

Current frame

FPS

Remaining time

----------------------------------------------------

LIVE DRONE MONITORING

----------------------------------------------------

Professional monitoring interface.

Include:

Live camera panel

Mini map placeholder

Drone status

Target tracking

Current coordinates placeholder

Altitude placeholder

Speed placeholder

Heading placeholder

Mission status

Detection timeline

Event log

Target lock indicator

----------------------------------------------------

ANALYTICS PAGE

----------------------------------------------------

Modern charts.

Create placeholder charts using sample data.

Charts:

Detection count over time

Object distribution

Confidence histogram

FPS over time

Inference time

Top detected classes

Detection heatmap placeholder

Accuracy trend

Include filters:

Today

Week

Month

Custom Range

----------------------------------------------------

DETECTION HISTORY

----------------------------------------------------

Table containing:

Thumbnail

Date

Time

Detection Count

Classes

Confidence

Download

Delete

Search

Pagination

Filters

----------------------------------------------------

SETTINGS PAGE

----------------------------------------------------

Sections:

Model Settings

Backend Settings

Camera Settings

Notification Settings

Appearance

Theme

Language

Confidence Threshold

IOU Threshold

Image Resolution

Video Resolution

API Endpoint

Save button

Reset button

----------------------------------------------------

HELP PAGE

----------------------------------------------------

FAQ

User Guide

Keyboard Shortcuts

Documentation

About Project

Version

----------------------------------------------------

FOOTER

----------------------------------------------------

Display:

ASTROX AI Drone Detection Dashboard

Version 1.0

Powered by YOLO11

Built with React + Tailwind CSS

----------------------------------------------------

ANIMATIONS

----------------------------------------------------

Use Framer Motion.

Smooth transitions.

Hover effects.

Animated cards.

Animated charts.

Animated sidebar.

Loading skeletons.

Beautiful page transitions.

----------------------------------------------------

COMPONENTS

----------------------------------------------------

Create reusable components.

StatCard

Sidebar

Navbar

CameraCard

DetectionTable

UploadZone

ChartCard

StatusBadge

LoadingSpinner

NotificationToast

SettingsPanel

----------------------------------------------------

API READY

----------------------------------------------------

Do NOT hardcode the backend.

Create a centralized API service.

Expected endpoints:

GET /health

POST /detect/image

POST /detect/video

GET /webcam/start

GET /webcam/stop

GET /detections

GET /analytics

GET /settings

POST /settings

Use Axios.

Store base URL in environment variables.

----------------------------------------------------

STATE MANAGEMENT

----------------------------------------------------

Use React Context or Zustand.

Maintain:

Authentication state

Theme

Detection results

Camera state

Settings

Notifications

----------------------------------------------------

CODE QUALITY

----------------------------------------------------

Use:

React

Vite

TypeScript

Tailwind CSS

Framer Motion

React Router

Lucide Icons

Axios

Reusable components

Proper folder structure

Lazy loading

Responsive design

Clean code

----------------------------------------------------

UI STYLE

----------------------------------------------------

Dark futuristic aerospace dashboard.

Glassmorphism.

Minimal.

Professional.

High-end defense software appearance.

Smooth gradients.

Soft shadows.

Rounded cards.

Blue/Cyan accent colors.

----------------------------------------------------

FINAL OUTPUT

----------------------------------------------------

Generate a complete frontend project with all pages, components, routing, mock data, reusable UI components, and placeholder API integrations. The application should be ready to connect to a FastAPI backend serving a YOLO11 object detection model. Focus on scalability, maintainability, and a polished user experience suitable for a professional AI surveillance and drone detection platform.

This project was built with [Lovable](https://lovable.dev).

**Live app**: https://astrox-guardian.lovable.app

## Build with Lovable

Continue developing this project in the [Lovable editor](https://lovable.dev/projects/d140dbdb-bf58-462b-96bd-d3c3f5c6eade).

- **Ship faster**: describe what you want to build and Lovable handles the code.
- **Stay in sync**: every change made in Lovable is committed straight to this repository.
- **Full ownership**: this code is yours. Push to `main` on GitHub and your changes sync back into Lovable, ready for your next prompt.

## Development

Prefer working locally? You need Node.js and npm — [install with nvm](https://github.com/nvm-sh/nvm#installing-and-updating).

```sh
git clone <this-repository-url>
cd <repository-name>
npm i
npm run dev
```
