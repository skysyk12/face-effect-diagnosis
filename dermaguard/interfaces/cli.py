"""
CLI interface for DermaGuard AI.

Provides command-line access to all agent features.
Usage: dermaguard <command> [options]
"""

import typer
from typing import Optional, List
from datetime import date
from pathlib import Path
import json
import sys

from rich.console import Console
from rich.table import Table
from rich.panel import Panel
from rich.markdown import Markdown
from rich import print as rprint

from ..core.agent import create_agent
from ..core.config import settings

app = typer.Typer(
    name="dermaguard",
    help="DermaGuard AI - Your Personal Skincare Assistant",
    add_completion=False
)

console = Console()

# Global agent instance (lazy loaded)
_agent = None


def get_agent(model: Optional[str] = None):
    """Get or create the agent instance."""
    global _agent
    if _agent is None or model:
        _agent = create_agent(model=model)
    return _agent


# --- Analysis Commands ---

@app.command()
def analyze(
    image: Path = typer.Argument(..., help="Path to facial image"),
    model: Optional[str] = typer.Option(None, "--model", "-m", help="Model: gemini/claude/openai"),
    save: bool = typer.Option(False, "--save", "-s", help="Save results to daily log"),
    recommendations: bool = typer.Option(False, "--recommendations", "-r", help="Include skincare recommendations"),
    json_output: bool = typer.Option(False, "--json", help="Output as JSON")
):
    """Analyze skin condition from a facial photo."""
    if not image.exists():
        console.print(f"[red]Error: Image not found: {image}[/red]")
        raise typer.Exit(1)

    agent = get_agent(model)

    with console.status("[bold green]Analyzing image..."):
        result = agent.execute_skill(
            "skin_analysis",
            image_path=str(image),
            include_recommendations=recommendations
        )

    if not result.success:
        console.print(f"[red]Analysis failed: {result.error}[/red]")
        raise typer.Exit(1)

    if json_output:
        print(json.dumps(result.data, indent=2, ensure_ascii=False))
        return

    # Display results
    condition = result.data["condition"]

    table = Table(title="Skin Analysis Results", show_header=True)
    table.add_column("Metric", style="cyan")
    table.add_column("Score", justify="center")
    table.add_column("Level", justify="center")

    def score_to_level(score, reverse=False):
        if reverse:
            score = 10 - score
        if score <= 3:
            return "[green]Good[/green]"
        elif score <= 6:
            return "[yellow]Moderate[/yellow]"
        else:
            return "[red]High[/red]"

    table.add_row("Redness", str(condition["redness_score"]), score_to_level(condition["redness_score"]))
    table.add_row("Acne Count", str(condition["acne_count"]), score_to_level(min(condition["acne_count"], 10)))
    table.add_row("Pore Visibility", str(condition["pore_visibility"]), score_to_level(condition["pore_visibility"]))
    table.add_row("Texture", str(condition["texture_score"]), score_to_level(condition["texture_score"], reverse=True))
    table.add_row("Pigmentation", str(condition["pigmentation_score"]), score_to_level(condition["pigmentation_score"]))
    table.add_row("Hydration", str(condition["hydration_estimate"]), score_to_level(condition["hydration_estimate"], reverse=True))

    console.print(table)
    console.print()

    if result.data.get("areas_of_concern"):
        console.print(f"[bold]Areas of Concern:[/bold] {', '.join(result.data['areas_of_concern'])}")

    console.print(Panel(result.data.get("summary", ""), title="Summary", border_style="blue"))

    if save:
        saved = agent.log_analysis(str(image))
        if saved:
            console.print(f"[green]✓ Saved to log for {saved.date}[/green]")


# --- Log Commands ---

@app.command()
def logs(
    days: int = typer.Option(30, "--days", "-d", help="Number of days to show"),
    json_output: bool = typer.Option(False, "--json", help="Output as JSON")
):
    """View recent skin logs."""
    agent = get_agent()
    log_entries = agent.get_logs(days=days)

    if not log_entries:
        console.print("[yellow]No logs found.[/yellow]")
        return

    if json_output:
        data = [log.model_dump(mode="json") for log in log_entries]
        print(json.dumps(data, indent=2, ensure_ascii=False, default=str))
        return

    table = Table(title=f"Skin Logs (Last {days} days)", show_header=True)
    table.add_column("Date", style="cyan")
    table.add_column("Redness", justify="center")
    table.add_column("Acne", justify="center")
    table.add_column("Sleep", justify="center")
    table.add_column("Photos", justify="center")
    table.add_column("Notes")

    for log in log_entries:
        table.add_row(
            str(log.date),
            str(log.condition.redness_score),
            str(log.condition.acne_count),
            f"{log.sleep_hours:.1f}h" if log.sleep_hours else "-",
            str(len(log.image_paths)),
            (log.notes[:30] + "...") if log.notes and len(log.notes) > 30 else (log.notes or "-")
        )

    console.print(table)


@app.command()
def log(
    log_date: str = typer.Option(None, "--date", "-d", help="Date (YYYY-MM-DD), default: today"),
    redness: Optional[int] = typer.Option(None, "--redness", "-r", help="Redness score 0-10"),
    acne: Optional[int] = typer.Option(None, "--acne", "-a", help="Acne count"),
    sleep: Optional[float] = typer.Option(None, "--sleep", "-s", help="Sleep hours"),
    notes: Optional[str] = typer.Option(None, "--notes", "-n", help="Notes"),
    triggers: Optional[str] = typer.Option(None, "--triggers", "-t", help="Diet/lifestyle triggers (comma-separated)")
):
    """Add or update a daily skin log."""
    agent = get_agent()

    try:
        target_date = date.fromisoformat(log_date) if log_date else date.today()
    except ValueError:
        console.print("[red]Invalid date format. Use YYYY-MM-DD[/red]")
        raise typer.Exit(1)

    diet_tags = [t.strip() for t in triggers.split(",")] if triggers else None

    saved = agent.save_log(
        log_date=target_date,
        redness_score=redness,
        acne_count=acne,
        sleep_hours=sleep,
        diet_tags=diet_tags,
        notes=notes
    )

    console.print(f"[green]✓ Log saved for {saved.date}[/green]")


# --- Chat Commands ---

@app.command()
def chat(
    model: Optional[str] = typer.Option(None, "--model", "-m", help="Model: gemini/claude/openai")
):
    """Start an interactive chat with Dr. Derma."""
    agent = get_agent(model)

    console.print(Panel(
        "[bold]Dr. Derma[/bold] - Your AI Dermatologist\n"
        "Type your questions about skin health.\n"
        "Commands: /clear (reset), /quit (exit), /image <path> (add image)",
        title="Welcome",
        border_style="green"
    ))

    while True:
        try:
            user_input = console.input("\n[bold cyan]You:[/bold cyan] ").strip()
        except (KeyboardInterrupt, EOFError):
            console.print("\n[yellow]Goodbye![/yellow]")
            break

        if not user_input:
            continue

        if user_input.lower() in ["/quit", "/exit", "/q"]:
            console.print("[yellow]Goodbye![/yellow]")
            break

        if user_input.lower() == "/clear":
            agent.clear_history()
            console.print("[green]Chat history cleared.[/green]")
            continue

        # Handle image attachments
        images = []
        if user_input.lower().startswith("/image "):
            parts = user_input.split(" ", 2)
            if len(parts) >= 2:
                img_path = parts[1]
                if Path(img_path).exists():
                    images.append(img_path)
                    user_input = parts[2] if len(parts) > 2 else "Please analyze this image."
                else:
                    console.print(f"[red]Image not found: {img_path}[/red]")
                    continue

        with console.status("[bold green]Thinking..."):
            response = agent.chat(user_input, images=images if images else None)

        console.print()
        console.print(Panel(Markdown(response), title="[bold green]Dr. Derma[/bold green]", border_style="green"))


# --- Routine Commands ---

routine_app = typer.Typer(help="Manage skincare routines")
app.add_typer(routine_app, name="routine")


@routine_app.command("list")
def routine_list():
    """List all skincare routines."""
    agent = get_agent()
    result = agent.execute_skill("routine_manager", action="list")

    if not result.success:
        console.print(f"[red]{result.error}[/red]")
        return

    routines = result.data.get("routines", [])
    if not routines:
        console.print("[yellow]No routines found. Create one with 'dermaguard routine suggest'[/yellow]")
        return

    for routine in routines:
        console.print(Panel(
            "\n".join([f"{s['order']}. {s['product_name']} ({s['category']})" for s in routine.get('steps', [])]),
            title=f"[bold]{routine['name']}[/bold]",
            border_style="cyan"
        ))


@routine_app.command("suggest")
def routine_suggest(
    routine_type: str = typer.Argument("morning", help="Routine type: morning/evening"),
    concerns: Optional[str] = typer.Option(None, "--concerns", "-c", help="Skin concerns (comma-separated)")
):
    """Get AI-suggested routine based on skin concerns."""
    agent = get_agent()

    concern_list = [c.strip() for c in concerns.split(",")] if concerns else []

    result = agent.suggest_routine(routine_type=routine_type, skin_concerns=concern_list)

    if not result.success:
        console.print(f"[red]{result.error}[/red]")
        return

    routine = result.data.get("suggested_routine", {})
    steps = routine.get("steps", [])

    console.print(Panel(
        "\n".join([f"{s['order']}. [cyan]{s['product_name']}[/cyan] ({s['category']})" for s in steps]),
        title=f"[bold]Suggested {routine.get('name', 'Routine')}[/bold]",
        border_style="green"
    ))


# --- Ingredient Commands ---

@app.command()
def ingredient(
    name: str = typer.Argument(..., help="Ingredient name to look up")
):
    """Look up information about a skincare ingredient."""
    agent = get_agent()

    with console.status(f"[bold green]Looking up {name}..."):
        result = agent.execute_skill("ingredient_lookup", ingredient_name=name)

    if not result.success:
        console.print(f"[red]{result.error}[/red]")
        return

    console.print(Panel(
        Markdown(result.data.get("info", "")),
        title=f"[bold]{name}[/bold]",
        border_style="blue"
    ))


@app.command()
def ingredients(
    text: Optional[str] = typer.Option(None, "--text", "-t", help="Ingredient list text"),
    image: Optional[Path] = typer.Option(None, "--image", "-i", help="Image of ingredient list")
):
    """Analyze a product's ingredient list."""
    if not text and not image:
        console.print("[red]Provide either --text or --image[/red]")
        raise typer.Exit(1)

    agent = get_agent()

    with console.status("[bold green]Analyzing ingredients..."):
        result = agent.analyze_ingredients(
            ingredients_text=text,
            image_path=str(image) if image else None
        )

    if not result.success:
        console.print(f"[red]{result.error}[/red]")
        return

    data = result.data

    # Safety summary
    safety_color = "green" if data.get("overall_safety", 3) >= 4 else "yellow" if data.get("overall_safety", 3) >= 3 else "red"
    console.print(f"\n[bold]Overall Safety:[/bold] [{safety_color}]{data.get('overall_safety', 'N/A')}/5[/{safety_color}]")
    console.print(f"[bold]Comedogenic Risk:[/bold] {data.get('comedogenic_risk', 'N/A')}")

    if data.get("key_actives"):
        console.print(f"\n[bold green]Key Actives:[/bold green] {', '.join(data['key_actives'])}")

    if data.get("potential_irritants"):
        console.print(f"[bold red]Potential Irritants:[/bold red] {', '.join(data['potential_irritants'])}")

    console.print(Panel(data.get("summary", result.message), title="Analysis", border_style="blue"))


# --- Utility Commands ---

@app.command()
def skills():
    """List all available skills."""
    agent = get_agent()
    skill_list = agent.list_skills()

    table = Table(title="Available Skills", show_header=True)
    table.add_column("Name", style="cyan")
    table.add_column("Description")
    table.add_column("Version")

    for skill in skill_list:
        table.add_row(skill["name"], skill["description"], skill["version"])

    console.print(table)


@app.command()
def serve(
    host: str = typer.Option("127.0.0.1", "--host", "-h", help="Host to bind to"),
    port: int = typer.Option(8000, "--port", "-p", help="Port to bind to"),
    reload: bool = typer.Option(False, "--reload", "-r", help="Enable auto-reload")
):
    """Start the API server."""
    try:
        import uvicorn
    except ImportError:
        console.print("[red]uvicorn not installed. Run: pip install uvicorn[/red]")
        raise typer.Exit(1)

    console.print(f"[green]Starting API server at http://{host}:{port}[/green]")
    uvicorn.run(
        "dermaguard.interfaces.api:app",
        host=host,
        port=port,
        reload=reload
    )


def main():
    """Entry point for the CLI."""
    app()


if __name__ == "__main__":
    main()
