
import swaggerJsdoc from "swagger-jsdoc";

const options: swaggerJsdoc.Options = {
  definition: {
    openapi: "3.1.0",

    info: {
      title: "SecureGateControl API",
      version: "1.0.0",
      description: `
        API documentation for SecureGateControl.

        Single-company application: the company running the system is
        described by one company profile.

        This API manages authentication, the company profile and
        application settings, users, role-based access control,
        employees, visitors, gate control and monitoring.
      `,
    },

    servers: [
      {
        url: process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000",
        description: "Development server",
      },
    ],

    tags: [
      {
        name: "Authentication",
        description: "Login, logout, sessions and account security",
      },
      { 
        name: "Users", 
        description:  "Manage user accounts and profiles, including user creation, retrieval, updating, deletion, account status management, and personal information."
      },
      {
        name: "Company",
        description: "Company profile (name, code, contact details, timezone, logo), application settings and user statistics.",
      },
      {
        name: "User Management",
        description: `
          Manage the company's user accounts: list, create, view, update,
          activate, suspend, disable and delete users, their sessions and
          activity. Access is controlled by permission codes (users.*),
          not by role names.
        `,
      },
      { 
        name: "Members", 
        description: "Member management" 
      },
      { 
        name: "RBAC", 
        description: "Modules, permissions, roles, permission grants, role inheritance, and delegation management."
      },
      { 
        name: "Health", 
        description: "API health checks" 
      },
      { 
        name: "Dashboard", 
        description: "Dashboard and statistics" 
      },
      { 
        name: "Invitations", 
        description: "Invitation management" 
      },
      { 
        name: "Reports", 
        description: "Reports and exports" 
      },
      { 
        name: "Settings", 
        description: "Application configuration" 
      },
      {
        name: "Gate Control",
        description: "Gate control and device APIs",
      },
    ],

    components: {
      securitySchemes: {
        CookieAuth: {
          type: "apiKey",
          in: "cookie",
          name: "access_token",
          description: "Authentication cookie used by the application.",
        },
      },

      schemas: {
        ApiSuccess: {
          type: "object",
          properties: {
            success: { type: "boolean", example: true },
            message: { type: "string" },
            data: {},
          },
        },

        ApiError: {
          type: "object",
          properties: {
            success: { type: "boolean", example: false },
            message: { type: "string" },
            error: {
              type: "object",
              properties: {
                code: { type: "string" },
                details: {},
              },
            },
          },
        },
      },
    },
  },

  // Scan Next.js API route files for Swagger annotations
  apis: ["./src/app/api/**/*.ts"],
};

const swaggerSpec = swaggerJsdoc(options);

export default swaggerSpec;
