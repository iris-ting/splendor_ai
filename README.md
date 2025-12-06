[![Review Assignment Due Date](https://classroom.github.com/assets/deadline-readme-button-22041afd0340ce965d47ae6ef1cefeee28c7c493a6346c4f15d667ab976d596c.svg)](https://classroom.github.com/a/dzOxpFxL)
# Splendor Board Game

A web-based implementation of the popular board game Splendor, featuring a Node.js backend and modern web frontend.

## Getting Started

This project uses a [dev container](https://containers.dev/) to ensure all developers have an identical development environment with the correct Node.js version, dependencies, and tools pre-configured. 

Additionally, the project integrates a local LLM (via [Ollama](https://docs.ollama.com/)) for the AI-powered card recommendation feature. This guide explains how to run the entire application end-to-end, including the AI integration.

### Setup

1. Open this project in [VS Code](https://code.visualstudio.com/)
2. Install the [Dev Containers extension](https://marketplace.visualstudio.com/items?itemName=ms-vscode-remote.remote-containers)
3. Click "Reopen in Container" when prompted

## Local LLM Setup
This project includes an AI-powered recommendation feature that uses a locally hosted Large Language Model (LLM) through **Ollama**. Follow the steps below to enable AI gameplay assistance.

### 1. Install Ollama (on the host machine)

Download and install Ollama from:   https://ollama.com/download

Verify installation: 
```bash
ollama --version
```


### 2. Pull the required model

The backend uses the lightweight `llama3.2:1b` model:
```bash
ollama pull llama3.2:1b
```


### 3. Make sure Ollama is running

Ollama normally runs automatically in the background, but you can start it manually if needed:
```bash
ollama serve
```

### 4. How the dev container accesses Ollama
The backend runs inside the VS Code dev container, but Ollama runs on your host machine.
To allow the container to reach Ollama, the backend uses:
```arduino
http://host.docker.internal:11434
```

### Launch

To start the entire application:

```bash
npm run dev
```

This will bring up the frontend server on port 3000 and the backend server on port 3001.

To forcibly stop the application:

```bash
npm run kill
```

### Test

To run the entire test suite (server, client, and shared):

```bash
npm run test
```

To run the end-to-end test for the 3 services (except for the ai-recommendation service):

```bash
npm run test:e2e
```

To run the unit tests and integrated tests for ai card recommendation service:
1. after completing local LLM setup, turn on the ollama service:
```bash
ollama serve
```
2. use another terminal to run following code
```bash
npm run test:llm:unit
```

To run the end-to-end test for for ai card recommendation service:

1. after completing local LLM setup, turn on the ollama service:
```bash
ollama serve
```
2. use another terminal to run following code
```bash
npm run test:llm:e2e
```