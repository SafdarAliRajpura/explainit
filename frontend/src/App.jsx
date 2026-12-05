import { MotionConfig } from 'framer-motion';
import Hero from './components/Hero';
import { LanguageProvider } from './context/LanguageContext';

function App() {
  return (
    <MotionConfig reducedMotion="user">
      <LanguageProvider>
        <Hero />
      </LanguageProvider>
    </MotionConfig>
  );
}

export default App;
