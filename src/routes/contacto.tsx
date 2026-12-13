import { createFileRoute, Link } from "@tanstack/react-router";
import { Mail } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Logo } from "@/components/layout/Logo";
import { LEGAL_EMAIL } from "@/components/legal/LegalPage";
import { pageHead } from "@/lib/seo";
import { AccountAccess } from "@/components/layout/AccountAccess";

export const Route = createFileRoute("/contacto")({
  head: pageHead("Contacto", "Solicita el alta de tu gimnasio en Meowscle. Te damos de alta nosotros."),
  component: Contacto,
});

const SUBJECT = encodeURIComponent("Solicitud de alta de gimnasio en Meowscle");
const BODY = encodeURIComponent(
  "Hola,\n\nQuiero dar de alta mi gimnasio en Meowscle.\n\nNombre del box:\nCiudad:\nNombre de contacto:\nTeléfono:\n\nGracias.",
);

function Contacto() {
  return (
    <div className="min-h-screen bg-hero">
      <header className="mx-auto flex max-w-3xl items-center justify-between px-5 py-5">
        <Link to="/">
          <Logo />
        </Link>
        <AccountAccess />
      </header>
      <main className="mx-auto max-w-3xl px-5 pb-16 pt-8">
        <h1 className="text-4xl font-bold">¿Quieres Meowscle en tu box?</h1>
        <p className="mt-4 text-lg text-muted-foreground">
          El alta de gimnasios no es automática. Escríbenos y te configuramos el box, el plan y el acceso de tus socios.
        </p>
        <p className="mt-3 text-muted-foreground">
          Si ya tienes código de tu gimnasio, inicia sesión y únete con ese código; no hace falta contactarnos.
        </p>
        <div className="mt-8 flex flex-wrap gap-3">
          <Button asChild size="lg">
            <a href={`mailto:${LEGAL_EMAIL}?subject=${SUBJECT}&body=${BODY}`}>
              <Mail className="size-4" />
              Escribir a {LEGAL_EMAIL}
            </a>
          </Button>
          <Button asChild size="lg" variant="secondary">
            <Link to="/auth" search={{ mode: "signup" }}>
              Ya tengo código · crear cuenta
            </Link>
          </Button>
        </div>
        <p className="mt-10 text-sm text-muted-foreground">
          <Link to="/" className="hover:text-foreground">
            Volver al inicio
          </Link>
          {" · "}
          <Link to="/precios" className="hover:text-foreground">
            Ver precios
          </Link>
        </p>
      </main>
    </div>
  );
}
