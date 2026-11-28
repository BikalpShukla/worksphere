import { describe, it, expect, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import Button from "@/components/ui/Button";

describe("Button Component", () => {
  it("renders the button with correct text", () => {
    render(<Button>Sign In</Button>);

    expect(
      screen.getByRole("button", { name: "Sign In" })
    ).toBeInTheDocument();
  });

  it("calls onClick when clicked", async () => {
    const user = userEvent.setup();
    const handleClick = vi.fn();

    render(
      <Button onClick={handleClick}>
        Click Me
      </Button>
    );

    await user.click(
      screen.getByRole("button", { name: "Click Me" })
    );

    expect(handleClick).toHaveBeenCalledTimes(1);
  });

  it("prevents clicks when disabled", async () => {
    const user = userEvent.setup();
    const handleClick = vi.fn();

    render(
      <Button disabled onClick={handleClick}>
        Submit
      </Button>
    );

    const button = screen.getByRole("button");

    expect(button).toBeDisabled();

    await user.click(button);

    expect(handleClick).not.toHaveBeenCalled();
  });

  it("displays loading state correctly", () => {
    render(<Button isLoading>Submit</Button>);

    const button = screen.getByRole("button");

    expect(button).toBeDisabled();
    expect(button).toHaveTextContent("Loading...");
    expect(button).toHaveAttribute("aria-busy", "true");
  });

  it("uses button type by default", () => {
    render(<Button>Cancel</Button>);

    expect(screen.getByRole("button")).toHaveAttribute(
      "type",
      "button"
    );
  });

  it("supports submit button type", () => {
    render(<Button type="submit">Submit</Button>);

    expect(screen.getByRole("button")).toHaveAttribute(
      "type",
      "submit"
    );
  });
});