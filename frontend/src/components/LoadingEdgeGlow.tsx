"use client";

import React from "react";
import { AnimatePresence, motion } from "framer-motion";

export function LoadingEdgeGlow({ active }: { active: boolean }) {
  return (
    <AnimatePresence>
      {active && (
        <motion.div
          key="loading-edge-glow"
          aria-hidden="true"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
          className="edge-glow-loading"
        />
      )}
    </AnimatePresence>
  );
}
