import { render, screen } from "@testing-library/react-native";
import { HomeScreen } from "~/screens/HomeScreen";

describe("HomeScreen (#30)", () => {
  it("shows the BuddyUp title as a header", async () => {
    await render(<HomeScreen />);
    expect(screen.getByRole("header", { name: "BuddyUp" })).toBeOnTheScreen();
  });

  it("shows the tagline", async () => {
    await render(<HomeScreen />);
    expect(screen.getByText("Got a plan? Find people to do it with.")).toBeOnTheScreen();
  });
});
