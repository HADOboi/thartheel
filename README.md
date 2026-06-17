# Thartheel

A modern Quran recitation and memorization tracking platform designed to help users maintain consistency, track progress, and build sustainable reading habits.

## Live Demo

https://thartheel-sand.vercel.app

## Features

### Quran Recitation Tracking
![recitation view](README-assets/recitation-view.png)

* Track reading progress page-by-page
* Resume from the last reading position
* Daily reading history
* Khatm progress tracking

### Memorization (Hifdh) Tracking

* Mark memorized ayahs
* Track memorization progress
* Review completed memorization

### Streak System

* Daily recitation streaks
* Longest streak tracking
* Reading consistency analytics

### Cloud Synchronization

* Google Sign-In
* Firestore persistence
* Multi-device support
* User-specific data isolation

### User Accounts

* Secure Google Authentication
* Independent progress per user
* Private reading history and statistics

## Tech Stack

### Frontend

* React
* TypeScript
* Vite
* Material UI
* Zustand

### Backend Services

* Firebase Authentication
* Firebase Firestore

### Deployment

* Vercel

## Architecture

```text
User
  ↓
Google Authentication
  ↓
Firebase Auth
  ↓
Firestore

users/{uid}
 ├── profile
 ├── reading progress
 ├── streak data
 └── habit_logs
```

## Future Plans

* HADO Nexus integration
* Reading analytics dashboard
* Enhanced memorization tracking
* Mobile application

## Author

Abdul Haadi

Built as part of the HADO Nexus ecosystem.
