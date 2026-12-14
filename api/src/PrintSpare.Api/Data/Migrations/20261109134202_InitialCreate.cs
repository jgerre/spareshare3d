using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace PrintSpare.Api.Data.Migrations
{
    /// <inheritdoc />
    public partial class InitialCreate : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            var isSqlite = ActiveProvider == "Microsoft.EntityFrameworkCore.Sqlite";
            migrationBuilder.CreateTable(
                name: "AspNetRoles",
                columns: table => new
                {
                    Id = table.Column<int>(type: isSqlite ? "INTEGER" : "int", nullable: false)
                        .Annotation("Sqlite:Autoincrement", true)
                        .Annotation("SqlServer:Identity", "1, 1"),
                    Name = table.Column<string>(type: isSqlite ? "TEXT" : "nvarchar(256)", maxLength: 256, nullable: true),
                    NormalizedName = table.Column<string>(type: isSqlite ? "TEXT" : "nvarchar(256)", maxLength: 256, nullable: true),
                    ConcurrencyStamp = table.Column<string>(type: isSqlite ? "TEXT" : "nvarchar(max)", nullable: true)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_AspNetRoles", x => x.Id);
                });

            migrationBuilder.CreateTable(
                name: "AspNetUsers",
                columns: table => new
                {
                    Id = table.Column<int>(type: isSqlite ? "INTEGER" : "int", nullable: false)
                        .Annotation("Sqlite:Autoincrement", true)
                        .Annotation("SqlServer:Identity", "1, 1"),
                    Name = table.Column<string>(type: isSqlite ? "TEXT" : "nvarchar(80)", maxLength: 80, nullable: false),
                    IsAdmin = table.Column<bool>(type: isSqlite ? "INTEGER" : "bit", nullable: false, defaultValue: false),
                    CreatedAt = table.Column<DateTimeOffset>(type: isSqlite ? "TEXT" : "datetimeoffset", nullable: false),
                    UserName = table.Column<string>(type: isSqlite ? "TEXT" : "nvarchar(256)", maxLength: 256, nullable: true),
                    NormalizedUserName = table.Column<string>(type: isSqlite ? "TEXT" : "nvarchar(256)", maxLength: 256, nullable: true),
                    Email = table.Column<string>(type: isSqlite ? "TEXT" : "nvarchar(256)", maxLength: 256, nullable: true),
                    NormalizedEmail = table.Column<string>(type: isSqlite ? "TEXT" : "nvarchar(256)", maxLength: 256, nullable: true),
                    EmailConfirmed = table.Column<bool>(type: isSqlite ? "INTEGER" : "bit", nullable: false),
                    PasswordHash = table.Column<string>(type: isSqlite ? "TEXT" : "nvarchar(max)", nullable: true),
                    SecurityStamp = table.Column<string>(type: isSqlite ? "TEXT" : "nvarchar(max)", nullable: true),
                    ConcurrencyStamp = table.Column<string>(type: isSqlite ? "TEXT" : "nvarchar(max)", nullable: true),
                    PhoneNumber = table.Column<string>(type: isSqlite ? "TEXT" : "nvarchar(max)", nullable: true),
                    PhoneNumberConfirmed = table.Column<bool>(type: isSqlite ? "INTEGER" : "bit", nullable: false),
                    TwoFactorEnabled = table.Column<bool>(type: isSqlite ? "INTEGER" : "bit", nullable: false),
                    LockoutEnd = table.Column<DateTimeOffset>(type: isSqlite ? "TEXT" : "datetimeoffset", nullable: true),
                    LockoutEnabled = table.Column<bool>(type: isSqlite ? "INTEGER" : "bit", nullable: false),
                    AccessFailedCount = table.Column<int>(type: isSqlite ? "INTEGER" : "int", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_AspNetUsers", x => x.Id);
                });

            migrationBuilder.CreateTable(
                name: "Categories",
                columns: table => new
                {
                    Id = table.Column<int>(type: isSqlite ? "INTEGER" : "int", nullable: false)
                        .Annotation("Sqlite:Autoincrement", true)
                        .Annotation("SqlServer:Identity", "1, 1"),
                    Name = table.Column<string>(type: isSqlite ? "TEXT" : "nvarchar(120)", maxLength: 120, nullable: false),
                    Slug = table.Column<string>(type: isSqlite ? "TEXT" : "nvarchar(140)", maxLength: 140, nullable: false),
                    Description = table.Column<string>(type: isSqlite ? "TEXT" : "nvarchar(max)", nullable: true),
                    SortOrder = table.Column<int>(type: isSqlite ? "INTEGER" : "int", nullable: false, defaultValue: 0),
                    CreatedAt = table.Column<DateTimeOffset>(type: isSqlite ? "TEXT" : "datetimeoffset", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_Categories", x => x.Id);
                });

            migrationBuilder.CreateTable(
                name: "AspNetRoleClaims",
                columns: table => new
                {
                    Id = table.Column<int>(type: isSqlite ? "INTEGER" : "int", nullable: false)
                        .Annotation("Sqlite:Autoincrement", true)
                        .Annotation("SqlServer:Identity", "1, 1"),
                    RoleId = table.Column<int>(type: isSqlite ? "INTEGER" : "int", nullable: false),
                    ClaimType = table.Column<string>(type: isSqlite ? "TEXT" : "nvarchar(max)", nullable: true),
                    ClaimValue = table.Column<string>(type: isSqlite ? "TEXT" : "nvarchar(max)", nullable: true)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_AspNetRoleClaims", x => x.Id);
                    table.ForeignKey(
                        name: "FK_AspNetRoleClaims_AspNetRoles_RoleId",
                        column: x => x.RoleId,
                        principalTable: "AspNetRoles",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Cascade);
                });

            migrationBuilder.CreateTable(
                name: "AspNetUserClaims",
                columns: table => new
                {
                    Id = table.Column<int>(type: isSqlite ? "INTEGER" : "int", nullable: false)
                        .Annotation("Sqlite:Autoincrement", true)
                        .Annotation("SqlServer:Identity", "1, 1"),
                    UserId = table.Column<int>(type: isSqlite ? "INTEGER" : "int", nullable: false),
                    ClaimType = table.Column<string>(type: isSqlite ? "TEXT" : "nvarchar(max)", nullable: true),
                    ClaimValue = table.Column<string>(type: isSqlite ? "TEXT" : "nvarchar(max)", nullable: true)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_AspNetUserClaims", x => x.Id);
                    table.ForeignKey(
                        name: "FK_AspNetUserClaims_AspNetUsers_UserId",
                        column: x => x.UserId,
                        principalTable: "AspNetUsers",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Cascade);
                });

            migrationBuilder.CreateTable(
                name: "AspNetUserLogins",
                columns: table => new
                {
                    LoginProvider = table.Column<string>(type: isSqlite ? "TEXT" : "nvarchar(max)", nullable: false),
                    ProviderKey = table.Column<string>(type: isSqlite ? "TEXT" : "nvarchar(max)", nullable: false),
                    ProviderDisplayName = table.Column<string>(type: isSqlite ? "TEXT" : "nvarchar(max)", nullable: true),
                    UserId = table.Column<int>(type: isSqlite ? "INTEGER" : "int", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_AspNetUserLogins", x => new { x.LoginProvider, x.ProviderKey });
                    table.ForeignKey(
                        name: "FK_AspNetUserLogins_AspNetUsers_UserId",
                        column: x => x.UserId,
                        principalTable: "AspNetUsers",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Cascade);
                });

            migrationBuilder.CreateTable(
                name: "AspNetUserRoles",
                columns: table => new
                {
                    UserId = table.Column<int>(type: isSqlite ? "INTEGER" : "int", nullable: false),
                    RoleId = table.Column<int>(type: isSqlite ? "INTEGER" : "int", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_AspNetUserRoles", x => new { x.UserId, x.RoleId });
                    table.ForeignKey(
                        name: "FK_AspNetUserRoles_AspNetRoles_RoleId",
                        column: x => x.RoleId,
                        principalTable: "AspNetRoles",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Cascade);
                    table.ForeignKey(
                        name: "FK_AspNetUserRoles_AspNetUsers_UserId",
                        column: x => x.UserId,
                        principalTable: "AspNetUsers",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Cascade);
                });

            migrationBuilder.CreateTable(
                name: "AspNetUserTokens",
                columns: table => new
                {
                    UserId = table.Column<int>(type: isSqlite ? "INTEGER" : "int", nullable: false),
                    LoginProvider = table.Column<string>(type: isSqlite ? "TEXT" : "nvarchar(max)", nullable: false),
                    Name = table.Column<string>(type: isSqlite ? "TEXT" : "nvarchar(max)", nullable: false),
                    Value = table.Column<string>(type: isSqlite ? "TEXT" : "nvarchar(max)", nullable: true)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_AspNetUserTokens", x => new { x.UserId, x.LoginProvider, x.Name });
                    table.ForeignKey(
                        name: "FK_AspNetUserTokens_AspNetUsers_UserId",
                        column: x => x.UserId,
                        principalTable: "AspNetUsers",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Cascade);
                });

            migrationBuilder.CreateTable(
                name: "Models",
                columns: table => new
                {
                    Id = table.Column<int>(type: isSqlite ? "INTEGER" : "int", nullable: false)
                        .Annotation("Sqlite:Autoincrement", true)
                        .Annotation("SqlServer:Identity", "1, 1"),
                    UserId = table.Column<int>(type: isSqlite ? "INTEGER" : "int", nullable: false),
                    CategoryId = table.Column<int>(type: isSqlite ? "INTEGER" : "int", nullable: false),
                    Title = table.Column<string>(type: isSqlite ? "TEXT" : "nvarchar(160)", maxLength: 160, nullable: false),
                    Description = table.Column<string>(type: isSqlite ? "TEXT" : "nvarchar(5000)", maxLength: 5000, nullable: false),
                    Status = table.Column<string>(type: isSqlite ? "TEXT" : "nvarchar(20)", maxLength: 20, nullable: false),
                    PreviewPath = table.Column<string>(type: isSqlite ? "TEXT" : "nvarchar(max)", nullable: true),
                    FileType = table.Column<string>(type: isSqlite ? "TEXT" : "nvarchar(8)", maxLength: 8, nullable: true),
                    FileSize = table.Column<long>(type: isSqlite ? "INTEGER" : "bigint", nullable: true),
                    DownloadCount = table.Column<int>(type: isSqlite ? "INTEGER" : "int", nullable: false),
                    CreatedAt = table.Column<DateTimeOffset>(type: isSqlite ? "TEXT" : "datetimeoffset", nullable: false),
                    UpdatedAt = table.Column<DateTimeOffset>(type: isSqlite ? "TEXT" : "datetimeoffset", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_Models", x => x.Id);
                    table.ForeignKey(
                        name: "FK_Models_AspNetUsers_UserId",
                        column: x => x.UserId,
                        principalTable: "AspNetUsers",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Cascade);
                    table.ForeignKey(
                        name: "FK_Models_Categories_CategoryId",
                        column: x => x.CategoryId,
                        principalTable: "Categories",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                });

            migrationBuilder.CreateTable(
                name: "ModelParts",
                columns: table => new
                {
                    Id = table.Column<int>(type: isSqlite ? "INTEGER" : "int", nullable: false)
                        .Annotation("Sqlite:Autoincrement", true)
                        .Annotation("SqlServer:Identity", "1, 1"),
                    ModelId = table.Column<int>(type: isSqlite ? "INTEGER" : "int", nullable: false),
                    Name = table.Column<string>(type: isSqlite ? "TEXT" : "nvarchar(160)", maxLength: 160, nullable: false),
                    FilePath = table.Column<string>(type: isSqlite ? "TEXT" : "nvarchar(500)", maxLength: 500, nullable: false),
                    FileType = table.Column<string>(type: isSqlite ? "TEXT" : "nvarchar(8)", maxLength: 8, nullable: false),
                    FileSize = table.Column<long>(type: isSqlite ? "INTEGER" : "bigint", nullable: false),
                    PreviewPath = table.Column<string>(type: isSqlite ? "TEXT" : "nvarchar(max)", nullable: true),
                    SortOrder = table.Column<int>(type: isSqlite ? "INTEGER" : "int", nullable: false),
                    DownloadCount = table.Column<int>(type: isSqlite ? "INTEGER" : "int", nullable: false),
                    CreatedAt = table.Column<DateTimeOffset>(type: isSqlite ? "TEXT" : "datetimeoffset", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_ModelParts", x => x.Id);
                    table.ForeignKey(
                        name: "FK_ModelParts_Models_ModelId",
                        column: x => x.ModelId,
                        principalTable: "Models",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Cascade);
                });

            migrationBuilder.CreateTable(
                name: "Rankings",
                columns: table => new
                {
                    Id = table.Column<int>(type: isSqlite ? "INTEGER" : "int", nullable: false)
                        .Annotation("Sqlite:Autoincrement", true)
                        .Annotation("SqlServer:Identity", "1, 1"),
                    ModelId = table.Column<int>(type: isSqlite ? "INTEGER" : "int", nullable: false),
                    UserId = table.Column<int>(type: isSqlite ? "INTEGER" : "int", nullable: false),
                    Rating = table.Column<int>(type: isSqlite ? "INTEGER" : "int", nullable: false),
                    CreatedAt = table.Column<DateTimeOffset>(type: isSqlite ? "TEXT" : "datetimeoffset", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_Rankings", x => x.Id);
                    table.ForeignKey(
                        name: "FK_Rankings_AspNetUsers_UserId",
                        column: x => x.UserId,
                        principalTable: "AspNetUsers",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Cascade);
                    table.ForeignKey(
                        name: "FK_Rankings_Models_ModelId",
                        column: x => x.ModelId,
                        principalTable: "Models",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Cascade);
                });

            migrationBuilder.CreateIndex(
                name: "IX_AspNetRoleClaims_RoleId",
                table: "AspNetRoleClaims",
                column: "RoleId");

            migrationBuilder.CreateIndex(
                name: "RoleNameIndex",
                table: "AspNetRoles",
                column: "NormalizedName",
                unique: true);

            migrationBuilder.CreateIndex(
                name: "IX_AspNetUserClaims_UserId",
                table: "AspNetUserClaims",
                column: "UserId");

            migrationBuilder.CreateIndex(
                name: "IX_AspNetUserLogins_UserId",
                table: "AspNetUserLogins",
                column: "UserId");

            migrationBuilder.CreateIndex(
                name: "IX_AspNetUserRoles_RoleId",
                table: "AspNetUserRoles",
                column: "RoleId");

            migrationBuilder.CreateIndex(
                name: "EmailIndex",
                table: "AspNetUsers",
                column: "NormalizedEmail");

            migrationBuilder.CreateIndex(
                name: "UserNameIndex",
                table: "AspNetUsers",
                column: "NormalizedUserName",
                unique: true);

            migrationBuilder.CreateIndex(
                name: "IX_Categories_Slug",
                table: "Categories",
                column: "Slug",
                unique: true);

            migrationBuilder.CreateIndex(
                name: "IX_ModelParts_ModelId_SortOrder",
                table: "ModelParts",
                columns: new[] { "ModelId", "SortOrder" });

            migrationBuilder.CreateIndex(
                name: "IX_Models_CategoryId_Status",
                table: "Models",
                columns: new[] { "CategoryId", "Status" });

            migrationBuilder.CreateIndex(
                name: "IX_Models_Status_CreatedAt",
                table: "Models",
                columns: new[] { "Status", "CreatedAt" });

            migrationBuilder.CreateIndex(
                name: "IX_Models_UserId",
                table: "Models",
                column: "UserId");

            migrationBuilder.CreateIndex(
                name: "IX_Rankings_ModelId_UserId",
                table: "Rankings",
                columns: new[] { "ModelId", "UserId" },
                unique: true);

            migrationBuilder.CreateIndex(
                name: "IX_Rankings_UserId",
                table: "Rankings",
                column: "UserId");
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropTable(
                name: "AspNetRoleClaims");

            migrationBuilder.DropTable(
                name: "AspNetUserClaims");

            migrationBuilder.DropTable(
                name: "AspNetUserLogins");

            migrationBuilder.DropTable(
                name: "AspNetUserRoles");

            migrationBuilder.DropTable(
                name: "AspNetUserTokens");

            migrationBuilder.DropTable(
                name: "ModelParts");

            migrationBuilder.DropTable(
                name: "Rankings");

            migrationBuilder.DropTable(
                name: "AspNetRoles");

            migrationBuilder.DropTable(
                name: "Models");

            migrationBuilder.DropTable(
                name: "AspNetUsers");

            migrationBuilder.DropTable(
                name: "Categories");
        }
    }
}
