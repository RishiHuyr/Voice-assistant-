# ORVYA 🎙️

### Your Voice. Your Freedom.

**ORVYA** is a multilingual voice-based form assistant designed to make filling online forms simple, accessible, and effortless. It guides users through every form field using voice instructions, allowing them to answer by speaking or typing in their preferred language.

## 🚀 Key Features

- **Voice-Guided Assistance:** Listens to and explains form questions.
- **Multilingual Support:** Makes form filling easier in Hindi and English.
- **Voice & Text Input:** Answer questions using your microphone or keyboard.
- **Smart Confirmation:** Review, correct, or repeat answers before moving ahead.
- **Form Validation:** Helps identify missing or incorrectly formatted information.
- **Document Assistance:** Provides a checklist of required documents.
- **User Control:** Keeps users informed and asks for confirmation before submission.

## ⚙️ How It Works

1. **Select Language** – Choose your preferred language.
2. **Choose Form** – Select the form you want to complete.
3. **Listen** – ORVYA reads each question aloud.
4. **Answer** – Speak your response or type it manually.
5. **Confirm** – Review and correct your answer.
6. **Validate** – Check for missing or incorrect details.
7. **Review** – View all entered information.
8. **Complete** – Confirm before submitting the form.

## 🏗️ Architecture

```mermaid
flowchart TD
    A[User Opens ORVYA] --> B[Select Language]
    B --> C[Choose Form]
    C --> D[Listen to Question]
    D --> E[Speak or Type Answer]
    E --> F[Confirm Answer]
    F --> G{Correct?}
    G -->|No| E
    G -->|Yes| H[Fill Next Field]
    H --> I[Validate Details]
    I --> J[Review Form]
    J --> K[Submit Form]
```

## 🛠️ Tech Stack

- **Frontend:** React.js
- **Styling:** Tailwind CSS
- **Speech Recognition:** Web Speech API
- **Text-to-Speech:** SpeechSynthesis API
- **Logic:** JavaScript
- **Validation:** JavaScript Form Validation

## 💡 Why ORVYA?

Many people find online forms confusing because of complicated language, technical terms, and lengthy instructions. ORVYA aims to reduce these barriers through simple voice-based guidance.

Our goal is to make digital services more accessible so that anyone can complete forms with greater confidence and independence.

## 🔮 Future Scope

- Support for more Indian languages.
- AI-powered form understanding.
- Integration with government and educational forms.
- Improved document recognition.
- Personalized voice assistance.

## 👥 Team

**Built with the vision of making digital access easier for everyone.**

- [Kanika Verma](https://github.com/vkanika775-chd)
- [Mohd Faisal](https://github.com/mohdfaisall157)

## 🤝 Contributing

Contributions, suggestions, and ideas are welcome!

1. Fork this repository.
2. Create a new branch.
3. Make your changes.
4. Submit a pull request.

## 📄 License

This project is available under the MIT License. Add a `LICENSE` file if you choose to distribute it under this license.

---

<p align="center">

**ORVYA — Listen. Speak. Confirm. Complete.**

*Your Voice. Your Freedom.*

</p>
