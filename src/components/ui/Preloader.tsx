import { AnimatePresence, motion } from 'motion/react';
import { PLATFORM_NAME } from '../../config/platform';

interface PreloaderProps {
  isLoading: boolean;
}

export default function Preloader({ isLoading }: PreloaderProps) {
  return (
    <AnimatePresence>
      {isLoading && (
        <motion.div
          initial={{ opacity: 1 }}
          exit={{ opacity: 0, transition: { duration: 0.45, ease: 'easeOut' } }}
          className="fixed inset-0 z-[100] flex flex-col items-center justify-center bg-[#F6F8FC] dark:bg-[#05050A]"
          role="status"
          aria-label="Chargement de l'interface"
        >
          <div className="relative flex items-center justify-center">
            <motion.div
              animate={{ scale: [1, 1.18, 1], opacity: [0.35, 0.8, 0.35] }}
              transition={{ duration: 1.6, repeat: Infinity }}
              className="h-24 w-24 rounded-full bg-gradient-to-tr from-violet-600 via-blue-500 to-cyan-400 blur-xl"
            />
            <div className="absolute h-12 w-12 rounded-full border-2 border-cyan-500/60 border-t-violet-600 dark:border-cyan-300/60 dark:border-t-violet-500 animate-spin" />
          </div>
          <p className="mt-6 font-display text-sm font-semibold tracking-[0.22em] text-slate-700 dark:text-slate-300">
            {PLATFORM_NAME}
          </p>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
