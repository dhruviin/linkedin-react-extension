# LinkedIn Messaging Assistant 🚀

A powerful browser extension built with **React** and **Vite** designed to streamline LinkedIn outreach. It provides a seamless interface for managing LinkedIn conversations, fetching message history, and automating quick replies.

![License](https://img.shields.io/badge/license-MIT-blue.svg)
![React](https://img.shields.io/badge/React-19-61dafb.svg)
![Vite](https://img.shields.io/badge/Vite-8-646cff.svg)

## ✨ Features

- 📨 **Conversation Management**: View and switch between your LinkedIn conversations directly from the side panel.
- 💬 **Quick Replies**: Send messages efficiently without manual typing.
- 🔄 **Real-time Sync**: Automatically fetches and displays the latest messages from your active conversation.
- 🛡️ **Stealth Mode**: Uses localized content scripts to interact safely with LinkedIn.
- ⚡ **Side Panel Support**: Integrates perfectly with Chrome's Side Panel API for a non-intrusive experience.

## 🛠️ Tech Stack

- **Framework**: [React 19](https://reactjs.org/)
- **Bundler**: [Vite 8](https://vitejs.dev/)
- **Extension Tooling**: [@crxjs/vite-plugin](https://crxjs.dev/)
- **Styling**: Vanilla CSS (Modern CSS variables)

## 🚀 Getting Started

### For Users (Installation)

1. **Download the project**: Clone this repository or download the latest release.
2. **Build the extension**:
   ```bash
   npm install
   npm run build
   ```
3. **Load in Chrome**:
   - Open Chrome and navigate to `chrome://extensions/`.
   - Enable **Developer mode** (toggle in the top right).
   - Click **Load unpacked**.
   - Select the `dist` folder generated after the build.
4. **Use on LinkedIn**:
   - Go to [LinkedIn](https://www.linkedin.com).
   - Click the extension icon to open the assistant.

### For Developers (Setup)

To start developing on this project:

1. **Clone the repo**:
   ```bash
   git clone https://github.com/YOUR_USERNAME/linkedin-react-extension.git
   cd linkedin-react-extension
   ```
2. **Install dependencies**:
   ```bash
   npm install
   ```
3. **Run Dev Mode**:
   ```bash
   npm run dev
   ```
   *Note: This will watch for changes and automatically rebuild the extension.*

## 🤝 Contributing

Contributions are what make the open source community such an amazing place to learn, inspire, and create. Any contributions you make are **greatly appreciated**.

1. Fork the Project
2. Create your Feature Branch (`git checkout -b feature/AmazingFeature`)
3. Commit your Changes (`git commit -m 'Add some AmazingFeature'`)
4. Push to the Branch (`git push origin feature/AmazingFeature`)
5. Open a Pull Request

## 📄 License

Distributed under the MIT License. See `LICENSE` for more information.

## 📧 Contact

Your Name - [@your_twitter](https://twitter.com/your_twitter) - email@example.com

Project Link: [https://github.com/YOUR_USERNAME/linkedin-react-extension](https://github.com/YOUR_USERNAME/linkedin-react-extension)
