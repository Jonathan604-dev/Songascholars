import "@testing-library/jest-dom";
import { useDemoStore } from "@/lib/store/demo-store";
import { createSeedDatabase } from "./fixtures/mock-data/seed";

// The app ships with an empty database. Portal tests call resetDemoData() and then need
// known records, so in tests only, a reset also loads the sample data.
const resetToEmpty = useDemoStore.getState().resetDemoData;
useDemoStore.setState({
  resetDemoData: () => {
    resetToEmpty();
    useDemoStore.getState().importDatabase(createSeedDatabase());
  },
});
