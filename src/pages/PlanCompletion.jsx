import React from "react";
import { SignupWizard } from "../components/client/SignupWizard";
import { useToast } from "@components/ui/ToastProvider";

export const PlanCompletion = ({
  plan,
  currentUser,
  onBack,
  onNavigate,
  onUserUpdate,
  onComplete,
}) => {
  const { addToast } = useToast();

  const handleComplete = (user) => {
    addToast("Signup successful! Welcome aboard.", "success");
    if (onComplete) {
      onComplete(user);
      return;
    }
    if (onUserUpdate) onUserUpdate(user);
    if (onNavigate) onNavigate("dashboard");
  };

  return (
    <SignupWizard
      initialPlan={plan}
      currentUser={currentUser}
      onBack={onBack}
      onComplete={handleComplete}
    />
  );
};
