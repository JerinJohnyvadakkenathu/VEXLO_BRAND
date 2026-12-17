package main

import (
	"crypto/rand"
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"log"
	"math/big"
	"mime"
	"net"
	"net/http"
	"net/mail"
	"net/smtp"
	"net/url"
	"os"
	"path/filepath"
	"strconv"
	"strings"
	"sync"
	"time"

	"github.com/joho/godotenv"
	"golang.org/x/crypto/bcrypt"
	"gorm.io/driver/postgres"
	"gorm.io/gorm"
	"gorm.io/gorm/logger"
)

const sessionCookieName = "vexlo_session"
const sessionDuration = 30 * 24 * time.Hour

type User struct {
	ID            uint      `gorm:"primaryKey" json:"id"`
	Name          string    `gorm:"size:100;not null" json:"name"`
	Email         string    `gorm:"size:254;not null;uniqueIndex" json:"email"`
	PasswordHash  string    `gorm:"not null" json:"-"`
	IsAdmin       bool      `gorm:"not null;default:false" json:"isAdmin"`
	IsSuspended   bool      `gorm:"not null;default:false" json:"isSuspended"`
	EmailVerified bool      `gorm:"not null;default:false" json:"emailVerified"`
	CreatedAt     time.Time `json:"createdAt"`
	UpdatedAt     time.Time `json:"updatedAt"`
}

type Session struct {
	ID        uint      `gorm:"primaryKey"`
	TokenHash string    `gorm:"size:64;not null;uniqueIndex"`
	UserID    uint      `gorm:"not null;index"`
	ExpiresAt time.Time `gorm:"not null;index"`
	CreatedAt time.Time
}

type EmailVerification struct {
	ID        uint      `gorm:"primaryKey"`
	UserID    uint      `gorm:"not null;uniqueIndex"`
	CodeHash  string    `gorm:"not null"`
	ExpiresAt time.Time `gorm:"not null;index"`
	Attempts  int       `gorm:"not null;default:0"`
	CreatedAt time.Time
}

type Product struct {
	ID          uint             `gorm:"primaryKey" json:"id"`
	Slug        string           `gorm:"size:120;not null;uniqueIndex" json:"slug"`
	Name        string           `gorm:"size:180;not null" json:"name"`
	Category    string           `gorm:"size:80;not null;index" json:"category"`
	Type        string           `gorm:"size:180" json:"type"`
	Description string           `gorm:"type:text" json:"description"`
	PricePaise  int64            `gorm:"not null;default:0" json:"pricePaise"`
	Tag         string           `gorm:"size:40" json:"tag"`
	IsNew       bool             `gorm:"not null;default:false" json:"isNew"`
	Image       string           `gorm:"size:500" json:"image"`
	Alt         string           `gorm:"size:250" json:"alt"`
	Colors      []string         `gorm:"serializer:json;type:jsonb" json:"colors"`
	IsActive    bool             `gorm:"not null;default:false;index" json:"isActive"`
	Variants    []ProductVariant `gorm:"foreignKey:ProductID" json:"variants,omitempty"`
	CreatedAt   time.Time        `json:"createdAt"`
	UpdatedAt   time.Time        `json:"updatedAt"`
}

type ProductVariant struct {
	ID        uint      `gorm:"primaryKey" json:"id"`
	ProductID uint      `gorm:"not null;uniqueIndex:idx_product_size" json:"productId"`
	Product   Product   `gorm:"foreignKey:ProductID" json:"-"`
	Size      string    `gorm:"size:12;not null;uniqueIndex:idx_product_size" json:"size"`
	SKU       string    `gorm:"size:80;uniqueIndex" json:"sku"`
	Stock     int       `gorm:"not null;default:0" json:"stock"`
	CreatedAt time.Time `json:"createdAt"`
	UpdatedAt time.Time `json:"updatedAt"`
}

type CartItem struct {
	ID        uint           `gorm:"primaryKey" json:"id"`
	UserID    uint           `gorm:"not null;uniqueIndex:idx_user_variant" json:"userId"`
	VariantID uint           `gorm:"not null;uniqueIndex:idx_user_variant" json:"variantId"`
	Quantity  int            `gorm:"not null;default:1" json:"quantity"`
	Variant   ProductVariant `gorm:"foreignKey:VariantID" json:"-"`
	CreatedAt time.Time      `json:"createdAt"`
	UpdatedAt time.Time      `json:"updatedAt"`
}

type SavedItem struct {
	ID        uint `gorm:"primaryKey"`
	UserID    uint `gorm:"not null;uniqueIndex:idx_user_product"`
	ProductID uint `gorm:"not null;uniqueIndex:idx_user_product"`
	CreatedAt time.Time
}

type NewsletterSubscriber struct {
	ID        uint   `gorm:"primaryKey"`
	Email     string `gorm:"size:254;not null;uniqueIndex"`
	CreatedAt time.Time
}

type Order struct {
	ID            uint   `gorm:"primaryKey"`
	UserID        uint   `gorm:"not null;index"`
	TotalPaise    int64  `gorm:"not null;default:0"`
	PaymentStatus string `gorm:"size:30;not null;default:pending"`
	Status        string `gorm:"size:30;not null;default:new"`
	CreatedAt     time.Time
}

type app struct {
	db            *gorm.DB
	port          string
	production    bool
	passwordCost  int
	uploadDir     string
	loginMu       sync.Mutex
	loginFailures map[string][]time.Time
}

type apiError struct {
	Error string `json:"error"`
}

type userResponse struct {
	ID      uint   `json:"id"`
	Name    string `json:"name"`
	Email   string `json:"email"`
	IsAdmin bool   `json:"isAdmin"`
}

type productResponse struct {
	ID          uint           `json:"id"`
	Slug        string         `json:"slug"`
	Name        string         `json:"name"`
	Category    string         `json:"category"`
	Type        string         `json:"type"`
	Description string         `json:"description"`
	PricePaise  int64          `json:"pricePaise"`
	Tag         string         `json:"tag"`
	IsNew       bool           `json:"isNew"`
	Image       string         `json:"image"`
	Alt         string         `json:"alt"`
	Colors      []string       `json:"colors"`
	Sizes       []sizeResponse `json:"sizes"`
}

type sizeResponse struct {
	ID    uint   `json:"id"`
	Size  string `json:"size"`
	SKU   string `json:"sku"`
	Stock int    `json:"stock"`
}

type cartLineResponse struct {
	ID        uint            `json:"id"`
	VariantID uint            `json:"variantId"`
	Size      string          `json:"size"`
	Quantity  int             `json:"quantity"`
	Product   productResponse `json:"product"`
}

type adminProductInput struct {
	Slug        string   `json:"slug"`
	Name        string   `json:"name"`
	Category    string   `json:"category"`
	Type        string   `json:"type"`
	Description string   `json:"description"`
	PricePaise  int64    `json:"pricePaise"`
	Tag         string   `json:"tag"`
	IsNew       bool     `json:"isNew"`
	Image       string   `json:"image"`
	Alt         string   `json:"alt"`
	Colors      []string `json:"colors"`
	IsActive    bool     `json:"isActive"`
	Sizes       []struct {
		Size  string `json:"size"`
		SKU   string `json:"sku"`
		Stock int    `json:"stock"`
	} `json:"sizes"`
}

func main() {
	_ = godotenv.Load()

	port := env("PORT", env("HTTP_PORT", "8080"))
	dbURL := url.URL{Scheme: "postgres", User: url.UserPassword(os.Getenv("DB_USER"), os.Getenv("DB_PASSWORD")), Host: net.JoinHostPort(env("DB_HOST", "127.0.0.1"), env("DB_PORT", "5432")), Path: "/" + os.Getenv("DB_NAME")}
	dsn := dbURL.String() + "?sslmode=" + url.QueryEscape(env("DB_SSLMODE", "disable"))

	db, err := gorm.Open(postgres.Open(dsn), &gorm.Config{Logger: logger.Default.LogMode(logger.Warn)})
	if err != nil {
		log.Fatalf("connect to PostgreSQL: %v", err)
	}
	if err := db.AutoMigrate(&User{}, &Session{}, &EmailVerification{}, &Product{}, &ProductVariant{}, &CartItem{}, &SavedItem{}, &NewsletterSubscriber{}, &Order{}); err != nil {
		log.Fatalf("migrate database: %v", err)
	}
	if err := db.Exec("DELETE FROM sessions WHERE expires_at < ?", time.Now()).Error; err != nil {
		log.Printf("clean expired sessions: %v", err)
	}

	uploadDir := env("UPLOAD_DIR", "uploads")
	if err := os.MkdirAll(uploadDir, 0750); err != nil {
		log.Fatalf("prepare product image folder: %v", err)
	}
	app := &app{db: db, port: port, production: strings.EqualFold(env("APP_ENV", "development"), "production"), passwordCost: bcrypt.DefaultCost, uploadDir: uploadDir, loginFailures: make(map[string][]time.Time)}
	server := &http.Server{
		Addr:              ":" + port,
		Handler:           app.routes(),
		ReadHeaderTimeout: 5 * time.Second,
		ReadTimeout:       15 * time.Second,
		WriteTimeout:      20 * time.Second,
		IdleTimeout:       60 * time.Second,
	}
	log.Printf("VEXLO API listening on http://localhost:%s", port)
	log.Fatal(server.ListenAndServe())
}

func (a *app) routes() http.Handler {
	mux := http.NewServeMux()
	mux.HandleFunc("GET /api/health", a.health)
	mux.HandleFunc("GET /api/products", a.listProducts)
	mux.HandleFunc("POST /api/auth/register", a.register)
	mux.HandleFunc("POST /api/auth/verify-email", a.verifyEmail)
	mux.HandleFunc("POST /api/auth/resend-verification", a.resendVerification)
	mux.HandleFunc("POST /api/auth/login", a.login)
	mux.HandleFunc("POST /api/auth/logout", a.logout)
	mux.HandleFunc("GET /api/auth/me", a.me)
	mux.HandleFunc("GET /api/cart", a.getCart)
	mux.HandleFunc("POST /api/cart/items", a.addCartItem)
	mux.HandleFunc("PUT /api/cart/items/{variantID}", a.updateCartItem)
	mux.HandleFunc("DELETE /api/cart/items/{variantID}", a.removeCartItem)
	mux.HandleFunc("GET /api/saved", a.getSaved)
	mux.HandleFunc("POST /api/saved/{productID}", a.saveProduct)
	mux.HandleFunc("DELETE /api/saved/{productID}", a.unsaveProduct)
	mux.HandleFunc("POST /api/newsletter", a.subscribeNewsletter)
	mux.HandleFunc("GET /api/admin/products", a.adminOnly(a.adminListProducts))
	mux.HandleFunc("POST /api/admin/products", a.adminOnly(a.adminCreateProduct))
	mux.HandleFunc("PUT /api/admin/products/{productID}", a.adminOnly(a.adminUpdateProduct))
	mux.HandleFunc("DELETE /api/admin/products/{productID}", a.adminOnly(a.adminArchiveProduct))
	mux.HandleFunc("POST /api/admin/images", a.adminOnly(a.adminUploadImage))
	mux.HandleFunc("GET /api/admin/users", a.adminOnly(a.adminListUsers))
	mux.HandleFunc("PATCH /api/admin/users/{userID}", a.adminOnly(a.adminSetUserStatus))
	mux.HandleFunc("GET /api/admin/finance", a.adminOnly(a.adminFinanceSummary))
	mux.Handle("/uploads/", http.StripPrefix("/uploads/", http.FileServer(http.Dir(a.uploadDir))))
	return cors(env("CORS_ORIGIN", "*"))(securityHeaders(mux))
}

func (a *app) adminOnly(next http.HandlerFunc) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		user, ok := a.currentUser(r)
		if !ok || !user.IsAdmin {
			http.NotFound(w, r)
			return
		}
		next(w, r)
	}
}

func (a *app) adminListProducts(w http.ResponseWriter, r *http.Request) {
	var products []Product
	if err := a.db.Preload("Variants").Order("created_at DESC, id DESC").Find(&products).Error; err != nil {
		writeError(w, http.StatusInternalServerError, "Could not load products")
		return
	}
	response := make([]productResponse, 0, len(products))
	for _, product := range products {
		response = append(response, toProductResponse(product))
	}
	writeJSON(w, http.StatusOK, map[string]any{"products": response})
}

func (a *app) adminCreateProduct(w http.ResponseWriter, r *http.Request) {
	var input adminProductInput
	if !decodeJSON(w, r, &input) || !validAdminProduct(w, &input) {
		return
	}
	product := productFromInput(input)
	err := a.db.Transaction(func(tx *gorm.DB) error {
		if err := tx.Create(&product).Error; err != nil {
			return err
		}
		return a.saveVariants(tx, product.ID, input.Sizes)
	})
	if err != nil {
		if isUniqueConflict(err) {
			writeError(w, http.StatusConflict, "That product slug or size SKU is already in use")
			return
		}
		writeError(w, http.StatusInternalServerError, "Could not create product")
		return
	}
	a.adminGetProduct(w, product.ID, http.StatusCreated)
}

func (a *app) adminUpdateProduct(w http.ResponseWriter, r *http.Request) {
	productID, ok := adminPathID(w, r)
	if !ok {
		return
	}
	var input adminProductInput
	if !decodeJSON(w, r, &input) || !validAdminProduct(w, &input) {
		return
	}
	err := a.db.Transaction(func(tx *gorm.DB) error {
		var product Product
		if err := tx.First(&product, productID).Error; err != nil {
			return err
		}
		updated := productFromInput(input)
		updated.ID = product.ID
		if err := tx.Model(&product).Select("Slug", "Name", "Category", "Type", "Description", "PricePaise", "Tag", "IsNew", "Image", "Alt", "Colors", "IsActive").Updates(&updated).Error; err != nil {
			return err
		}
		return a.saveVariants(tx, product.ID, input.Sizes)
	})
	if err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			writeError(w, http.StatusNotFound, "Product not found")
		} else if isUniqueConflict(err) {
			writeError(w, http.StatusConflict, "That product slug or size SKU is already in use")
		} else {
			writeError(w, http.StatusInternalServerError, "Could not update product")
		}
		return
	}
	a.adminGetProduct(w, uint(productID), http.StatusOK)
}

func (a *app) adminArchiveProduct(w http.ResponseWriter, r *http.Request) {
	productID, ok := adminPathID(w, r)
	if !ok {
		return
	}
	result := a.db.Model(&Product{}).Where("id = ?", productID).Update("is_active", false)
	if result.Error != nil {
		writeError(w, http.StatusInternalServerError, "Could not archive product")
		return
	}
	if result.RowsAffected == 0 {
		writeError(w, http.StatusNotFound, "Product not found")
		return
	}
	w.WriteHeader(http.StatusNoContent)
}

func (a *app) adminGetProduct(w http.ResponseWriter, productID uint, status int) {
	var product Product
	if err := a.db.Preload("Variants").First(&product, productID).Error; err != nil {
		writeError(w, http.StatusInternalServerError, "Could not load saved product")
		return
	}
	writeJSON(w, status, toProductResponse(product))
}

func (a *app) adminUploadImage(w http.ResponseWriter, r *http.Request) {
	r.Body = http.MaxBytesReader(w, r.Body, 8<<20)
	if err := r.ParseMultipartForm(8 << 20); err != nil {
		writeError(w, http.StatusBadRequest, "Choose an image smaller than 8 MB")
		return
	}
	file, _, err := r.FormFile("image")
	if err != nil {
		writeError(w, http.StatusBadRequest, "Choose an image file")
		return
	}
	defer file.Close()
	content := make([]byte, 512)
	n, readErr := file.Read(content)
	if readErr != nil && !errors.Is(readErr, io.EOF) {
		writeError(w, http.StatusBadRequest, "Could not read image")
		return
	}
	contentType, _, _ := mime.ParseMediaType(http.DetectContentType(content[:n]))
	extensions := map[string]string{"image/jpeg": ".jpg", "image/png": ".png", "image/webp": ".webp"}
	extension, allowed := extensions[contentType]
	if !allowed {
		writeError(w, http.StatusBadRequest, "Use a JPG, PNG, or WebP image")
		return
	}
	if _, err := file.Seek(0, io.SeekStart); err != nil {
		writeError(w, http.StatusInternalServerError, "Could not process image")
		return
	}
	randomName := make([]byte, 16)
	if _, err := rand.Read(randomName); err != nil {
		writeError(w, http.StatusInternalServerError, "Could not save image")
		return
	}
	filename := hex.EncodeToString(randomName) + extension
	destination, err := os.OpenFile(filepath.Join(a.uploadDir, filename), os.O_WRONLY|os.O_CREATE|os.O_EXCL, 0640)
	if err != nil {
		writeError(w, http.StatusInternalServerError, "Could not save image")
		return
	}
	defer destination.Close()
	if _, err := io.Copy(destination, file); err != nil {
		_ = os.Remove(filepath.Join(a.uploadDir, filename))
		writeError(w, http.StatusInternalServerError, "Could not save image")
		return
	}
	writeJSON(w, http.StatusCreated, map[string]string{"url": "/uploads/" + filename})
}

func (a *app) adminListUsers(w http.ResponseWriter, r *http.Request) {
	var users []User
	if err := a.db.Order("created_at DESC").Find(&users).Error; err != nil {
		writeError(w, http.StatusInternalServerError, "Could not load customers")
		return
	}
	type row struct {
		ID              uint      `json:"id"`
		Name            string    `json:"name"`
		Email           string    `json:"email"`
		IsSuspended     bool      `json:"isSuspended"`
		CreatedAt       time.Time `json:"createdAt"`
		OrderCount      int64     `json:"orderCount"`
		TotalSpentPaise int64     `json:"totalSpentPaise"`
	}
	response := make([]row, 0, len(users))
	for _, user := range users {
		var count, total int64
		a.db.Model(&Order{}).Where("user_id = ? AND payment_status = ?", user.ID, "paid").Count(&count)
		a.db.Model(&Order{}).Where("user_id = ? AND payment_status = ?", user.ID, "paid").Select("COALESCE(SUM(total_paise), 0)").Scan(&total)
		response = append(response, row{ID: user.ID, Name: user.Name, Email: user.Email, IsSuspended: user.IsSuspended, CreatedAt: user.CreatedAt, OrderCount: count, TotalSpentPaise: total})
	}
	writeJSON(w, http.StatusOK, map[string]any{"users": response})
}

func (a *app) adminFinanceSummary(w http.ResponseWriter, r *http.Request) {
	var summary struct {
		OrderCount     int64 `json:"orderCount"`
		PaidOrders     int64 `json:"paidOrders"`
		PendingOrders  int64 `json:"pendingOrders"`
		PaidTotalPaise int64 `json:"paidTotalPaise"`
	}
	if err := a.db.Model(&Order{}).Count(&summary.OrderCount).Error; err != nil {
		writeError(w, 500, "Could not load order summary")
		return
	}
	a.db.Model(&Order{}).Where("payment_status = ?", "paid").Count(&summary.PaidOrders)
	a.db.Model(&Order{}).Where("payment_status = ?", "pending").Count(&summary.PendingOrders)
	a.db.Model(&Order{}).Where("payment_status = ?", "paid").Select("COALESCE(SUM(total_paise), 0)").Scan(&summary.PaidTotalPaise)
	writeJSON(w, http.StatusOK, summary)
}

func (a *app) adminSetUserStatus(w http.ResponseWriter, r *http.Request) {
	userID, err := strconv.ParseUint(r.PathValue("userID"), 10, 32)
	if err != nil || userID == 0 {
		writeError(w, http.StatusBadRequest, "Invalid customer")
		return
	}
	var input struct {
		Suspended bool `json:"suspended"`
	}
	if !decodeJSON(w, r, &input) {
		return
	}
	var target User
	if err := a.db.First(&target, userID).Error; err != nil {
		writeError(w, http.StatusNotFound, "Customer not found")
		return
	}
	if target.IsAdmin {
		writeError(w, http.StatusConflict, "Admin accounts cannot be suspended here")
		return
	}
	if err := a.db.Model(&target).Update("is_suspended", input.Suspended).Error; err != nil {
		writeError(w, http.StatusInternalServerError, "Could not update customer")
		return
	}
	if input.Suspended {
		_ = a.db.Where("user_id = ?", target.ID).Delete(&Session{}).Error
	}
	w.WriteHeader(http.StatusNoContent)
}

func validAdminProduct(w http.ResponseWriter, input *adminProductInput) bool {
	input.Slug = strings.ToLower(strings.TrimSpace(input.Slug))
	input.Name = strings.TrimSpace(input.Name)
	input.Category = strings.TrimSpace(input.Category)
	if !validSlug(input.Slug) || input.Name == "" || len(input.Name) > 180 || input.Category == "" || len(input.Category) > 80 || input.PricePaise <= 0 || len(input.Sizes) == 0 {
		writeError(w, http.StatusBadRequest, "Enter a product name, valid URL slug, category, price, and at least one size")
		return false
	}
	if len(input.Type) > 180 || len(input.Tag) > 40 || len(input.Image) > 500 || len(input.Alt) > 250 || len(input.Colors) > 10 || len(input.Sizes) > 20 {
		writeError(w, http.StatusBadRequest, "Some product details exceed the allowed length")
		return false
	}
	if input.Image != "" && !strings.HasPrefix(input.Image, "https://") && !strings.HasPrefix(input.Image, "/uploads/") {
		writeError(w, http.StatusBadRequest, "Use an https image URL or upload an image")
		return false
	}
	seen := map[string]bool{}
	for _, size := range input.Sizes {
		key := strings.ToUpper(strings.TrimSpace(size.Size))
		if key == "" || len(key) > 12 || seen[key] || size.Stock < 0 || len(size.SKU) > 80 {
			writeError(w, http.StatusBadRequest, "Check the size rows: sizes must be unique and stock cannot be negative")
			return false
		}
		seen[key] = true
	}
	return true
}

func (a *app) saveVariants(tx *gorm.DB, productID uint, sizes []struct {
	Size  string `json:"size"`
	SKU   string `json:"sku"`
	Stock int    `json:"stock"`
}) error {
	if err := tx.Model(&ProductVariant{}).Where("product_id = ?", productID).Update("stock", 0).Error; err != nil {
		return err
	}
	for _, size := range sizes {
		variant := ProductVariant{ProductID: productID, Size: strings.ToUpper(strings.TrimSpace(size.Size)), SKU: strings.TrimSpace(size.SKU), Stock: size.Stock}
		if variant.SKU == "" {
			variant.SKU = fmt.Sprintf("VXL-%d-%s", productID, strings.ReplaceAll(variant.Size, " ", "-"))
		}
		if err := tx.Where("product_id = ? AND size = ?", productID, variant.Size).Assign(map[string]any{"sku": variant.SKU, "stock": variant.Stock}).FirstOrCreate(&variant).Error; err != nil {
			return err
		}
	}
	return nil
}

func productFromInput(input adminProductInput) Product {
	return Product{Slug: input.Slug, Name: input.Name, Category: input.Category, Type: strings.TrimSpace(input.Type), Description: strings.TrimSpace(input.Description), PricePaise: input.PricePaise, Tag: strings.TrimSpace(input.Tag), IsNew: input.IsNew, Image: strings.TrimSpace(input.Image), Alt: strings.TrimSpace(input.Alt), Colors: input.Colors, IsActive: input.IsActive}
}

func adminPathID(w http.ResponseWriter, r *http.Request) (uint, bool) {
	id, err := strconv.ParseUint(r.PathValue("productID"), 10, 32)
	if err != nil || id == 0 {
		writeError(w, http.StatusBadRequest, "Invalid product")
		return 0, false
	}
	return uint(id), true
}

func validSlug(slug string) bool {
	if slug == "" || len(slug) > 120 {
		return false
	}
	for _, character := range slug {
		if (character < 'a' || character > 'z') && (character < '0' || character > '9') && character != '-' {
			return false
		}
	}
	return true
}

func cors(allowedOrigin string) func(http.Handler) http.Handler {
	return func(next http.Handler) http.Handler {
		return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
			w.Header().Set("Access-Control-Allow-Origin", allowedOrigin)
			w.Header().Set("Access-Control-Allow-Methods", "GET, POST, PUT, DELETE, OPTIONS")
			w.Header().Set("Access-Control-Allow-Headers", "Content-Type, Cookie")
			w.Header().Set("Access-Control-Allow-Credentials", "true")

			if r.Method == http.MethodOptions {
				w.WriteHeader(http.StatusNoContent)
				return
			}

			next.ServeHTTP(w, r)
		})
	}
}

func securityHeaders(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("X-Content-Type-Options", "nosniff")
		w.Header().Set("Referrer-Policy", "strict-origin-when-cross-origin")
		w.Header().Set("X-Frame-Options", "DENY")
		next.ServeHTTP(w, r)
	})
}

func (a *app) health(w http.ResponseWriter, r *http.Request) {
	var now time.Time
	if err := a.db.Raw("SELECT CURRENT_TIMESTAMP").Scan(&now).Error; err != nil {
		writeError(w, http.StatusServiceUnavailable, "Database is unavailable")
		return
	}
	writeJSON(w, http.StatusOK, map[string]string{"status": "ok", "database": "connected"})
}

func (a *app) listProducts(w http.ResponseWriter, r *http.Request) {
	var products []Product
	if err := a.db.Preload("Variants").Where("is_active = ?", true).Order("created_at DESC, id DESC").Find(&products).Error; err != nil {
		writeError(w, http.StatusInternalServerError, "Could not load products")
		return
	}
	response := make([]productResponse, 0, len(products))
	for _, product := range products {
		response = append(response, toProductResponse(product))
	}
	writeJSON(w, http.StatusOK, map[string]any{"products": response})
}

func (a *app) register(w http.ResponseWriter, r *http.Request) {
	var input struct {
		Name     string `json:"name"`
		Email    string `json:"email"`
		Password string `json:"password"`
	}
	if !decodeJSON(w, r, &input) {
		return
	}
	input.Name = strings.TrimSpace(input.Name)
	input.Email = strings.ToLower(strings.TrimSpace(input.Email))
	if input.Name == "" || len([]rune(input.Name)) > 100 {
		writeError(w, http.StatusBadRequest, "Enter your name (up to 100 characters)")
		return
	}
	if !validEmail(input.Email) {
		writeError(w, http.StatusBadRequest, "Enter a valid email address")
		return
	}
	if len(input.Password) < 8 || len(input.Password) > 72 {
		writeError(w, http.StatusBadRequest, "Password must be between 8 and 72 characters")
		return
	}
	hash, err := bcrypt.GenerateFromPassword([]byte(input.Password), a.passwordCost)
	if err != nil {
		writeError(w, http.StatusInternalServerError, "Could not create account")
		return
	}
	user := User{Name: input.Name, Email: input.Email, PasswordHash: string(hash)}
	user.IsAdmin = strings.EqualFold(input.Email, strings.TrimSpace(env("ADMIN_EMAIL", ""))) && input.Email != ""
	code, err := verificationCode()
	if err != nil {
		writeError(w, http.StatusInternalServerError, "Could not create verification code")
		return
	}
	codeHash, err := bcrypt.GenerateFromPassword([]byte(code), a.passwordCost)
	if err != nil {
		writeError(w, http.StatusInternalServerError, "Could not create verification code")
		return
	}
	if err := a.sendVerificationEmail(user.Email, code); err != nil {
		log.Printf("send verification email: %v", err)
		if strings.Contains(err.Error(), "SMTP configuration") {
			writeError(w, http.StatusServiceUnavailable, "Email verification is not configured. Check the SMTP settings in backend/.env and restart the backend.")
		} else {
			writeError(w, http.StatusServiceUnavailable, "Could not send the verification email. Check that SMTP_USERNAME matches the Google account that created the App Password, and that SMTP_PASSWORD contains the new 16-character password.")
		}
		return
	}
	verification := EmailVerification{CodeHash: string(codeHash), ExpiresAt: time.Now().Add(10 * time.Minute)}
	if err := a.db.Transaction(func(tx *gorm.DB) error {
		if err := tx.Create(&user).Error; err != nil {
			return err
		}
		verification.UserID = user.ID
		return tx.Create(&verification).Error
	}); err != nil {
		if isUniqueConflict(err) {
			writeError(w, http.StatusConflict, "An account with this email already exists")
			return
		}
		writeError(w, http.StatusInternalServerError, "Could not create account")
		return
	}
	writeJSON(w, http.StatusCreated, map[string]any{"verificationRequired": true, "email": user.Email})
}

func (a *app) verifyEmail(w http.ResponseWriter, r *http.Request) {
	var input struct {
		Email string `json:"email"`
		Code  string `json:"code"`
	}
	if !decodeJSON(w, r, &input) {
		return
	}
	input.Email = strings.ToLower(strings.TrimSpace(input.Email))
	input.Code = strings.TrimSpace(input.Code)
	if !validEmail(input.Email) || len(input.Code) != 6 {
		writeError(w, http.StatusBadRequest, "Enter the six-digit code sent to your email")
		return
	}
	var user User
	if err := a.db.Where("email = ?", input.Email).First(&user).Error; err != nil {
		writeError(w, http.StatusBadRequest, "That code is invalid or expired. Request a new one.")
		return
	}
	if user.EmailVerified {
		writeError(w, http.StatusConflict, "This email is already verified. Please sign in.")
		return
	}
	var verification EmailVerification
	if err := a.db.Where("user_id = ?", user.ID).First(&verification).Error; err != nil || time.Now().After(verification.ExpiresAt) || verification.Attempts >= 5 {
		writeError(w, http.StatusBadRequest, "That code is invalid or expired. Request a new one.")
		return
	}
	if bcrypt.CompareHashAndPassword([]byte(verification.CodeHash), []byte(input.Code)) != nil {
		_ = a.db.Model(&verification).UpdateColumn("attempts", gorm.Expr("attempts + 1")).Error
		writeError(w, http.StatusBadRequest, "That code is invalid or expired. Request a new one.")
		return
	}
	if err := a.db.Transaction(func(tx *gorm.DB) error {
		if err := tx.Model(&user).Update("email_verified", true).Error; err != nil {
			return err
		}
		return tx.Delete(&verification).Error
	}); err != nil {
		writeError(w, http.StatusInternalServerError, "Could not verify your email")
		return
	}
	user.EmailVerified = true
	if err := a.createSession(w, user); err != nil {
		writeError(w, http.StatusInternalServerError, "Email verified, but sign-in failed. Please sign in")
		return
	}
	writeJSON(w, http.StatusOK, userResponse{ID: user.ID, Name: user.Name, Email: user.Email, IsAdmin: user.IsAdmin})
}

func (a *app) resendVerification(w http.ResponseWriter, r *http.Request) {
	var input struct {
		Email string `json:"email"`
	}
	if !decodeJSON(w, r, &input) {
		return
	}
	input.Email = strings.ToLower(strings.TrimSpace(input.Email))
	var user User
	if !validEmail(input.Email) || a.db.Where("email = ?", input.Email).First(&user).Error != nil || user.EmailVerified {
		writeJSON(w, http.StatusOK, map[string]string{"message": "If the account needs verification, a new code has been sent."})
		return
	}
	code, err := verificationCode()
	if err != nil {
		writeError(w, http.StatusInternalServerError, "Could not create verification code")
		return
	}
	hash, err := bcrypt.GenerateFromPassword([]byte(code), a.passwordCost)
	if err != nil {
		writeError(w, http.StatusInternalServerError, "Could not create verification code")
		return
	}
	verification := EmailVerification{UserID: user.ID, CodeHash: string(hash), ExpiresAt: time.Now().Add(10 * time.Minute)}
	if err := a.db.Where("user_id = ?", user.ID).Assign(verification).FirstOrCreate(&verification).Error; err != nil {
		writeError(w, http.StatusInternalServerError, "Could not prepare a new verification code")
		return
	}
	if err := a.sendVerificationEmail(user.Email, code); err != nil {
		log.Printf("resend verification email: %v", err)
		writeError(w, http.StatusServiceUnavailable, "Could not send the email right now. Please try again later.")
		return
	}
	writeJSON(w, http.StatusOK, map[string]string{"message": "If the account needs verification, a new code has been sent."})
}

func verificationCode() (string, error) {
	n, err := rand.Int(rand.Reader, big.NewInt(1_000_000))
	if err != nil {
		return "", err
	}
	return fmt.Sprintf("%06d", n.Int64()), nil
}

func (a *app) sendVerificationEmail(to, code string) error {
	host := strings.TrimSpace(env("SMTP_HOST", ""))
	port := strings.TrimSpace(env("SMTP_PORT", "587"))
	username := strings.TrimSpace(env("SMTP_USERNAME", ""))
	password := strings.ReplaceAll(strings.TrimSpace(os.Getenv("SMTP_PASSWORD")), " ", "")
	from := strings.TrimSpace(env("SMTP_FROM", username))
	if host == "" || username == "" || password == "" || from == "" {
		return errors.New("SMTP_HOST, SMTP_USERNAME, SMTP_PASSWORD, and SMTP_FROM must be configured")
	}
	fromAddress, err := mail.ParseAddress(from)
	if err != nil || fromAddress.Address != from {
		return errors.New("SMTP_FROM must be a valid email address")
	}
	toAddress, err := mail.ParseAddress(to)
	if err != nil {
		return err
	}
	message := "To: " + toAddress.Address + "\r\n" +
		"From: " + fromAddress.String() + "\r\n" +
		"Subject: Your VEXLO verification code\r\n" +
		"MIME-Version: 1.0\r\nContent-Type: text/plain; charset=UTF-8\r\n\r\n" +
		"Your VEXLO email verification code is " + code + ".\r\n\r\nIt expires in 10 minutes. If you did not create a VEXLO account, you can ignore this email.\r\n"
	return smtp.SendMail(net.JoinHostPort(host, port), smtp.PlainAuth("", username, password, host), fromAddress.Address, []string{toAddress.Address}, []byte(message))
}

func (a *app) login(w http.ResponseWriter, r *http.Request) {
	clientIP, _, splitErr := net.SplitHostPort(r.RemoteAddr)
	if splitErr != nil {
		clientIP = r.RemoteAddr
	}
	if !a.loginAllowed(clientIP) {
		writeError(w, http.StatusTooManyRequests, "Too many sign-in attempts. Try again in 15 minutes.")
		return
	}
	var input struct {
		Email    string `json:"email"`
		Password string `json:"password"`
	}
	if !decodeJSON(w, r, &input) {
		return
	}
	var user User
	err := a.db.Where("email = ?", strings.ToLower(strings.TrimSpace(input.Email))).First(&user).Error
	if err != nil || bcrypt.CompareHashAndPassword([]byte(user.PasswordHash), []byte(input.Password)) != nil {
		a.noteLoginFailure(clientIP)
		writeError(w, http.StatusUnauthorized, "Email or password is incorrect")
		return
	}
	if user.IsSuspended {
		writeError(w, http.StatusForbidden, "This account is temporarily unavailable")
		return
	}
	if !user.EmailVerified {
		writeError(w, http.StatusForbidden, "Verify your email before signing in. Check your inbox for the six-digit code.")
		return
	}
	a.clearLoginFailures(clientIP)
	if err := a.createSession(w, user); err != nil {
		writeError(w, http.StatusInternalServerError, "Could not sign in")
		return
	}
	writeJSON(w, http.StatusOK, userResponse{ID: user.ID, Name: user.Name, Email: user.Email, IsAdmin: user.IsAdmin})
}

func (a *app) logout(w http.ResponseWriter, r *http.Request) {
	if cookie, err := r.Cookie(sessionCookieName); err == nil {
		hash := hashToken(cookie.Value)
		_ = a.db.Where("token_hash = ?", hash).Delete(&Session{}).Error
	}
	http.SetCookie(w, &http.Cookie{Name: sessionCookieName, Value: "", Path: "/", HttpOnly: true, Secure: a.production, SameSite: func() http.SameSite { if a.production { return http.SameSiteNoneMode }; return http.SameSiteLaxMode }(), MaxAge: -1})
	w.WriteHeader(http.StatusNoContent)
}

func (a *app) me(w http.ResponseWriter, r *http.Request) {
	user, ok := a.currentUser(r)
	if !ok {
		writeError(w, http.StatusUnauthorized, "Sign in to continue")
		return
	}
	writeJSON(w, http.StatusOK, userResponse{ID: user.ID, Name: user.Name, Email: user.Email, IsAdmin: user.IsAdmin})
}

func (a *app) getCart(w http.ResponseWriter, r *http.Request) {
	user, ok := a.requireUser(w, r)
	if !ok {
		return
	}
	var items []CartItem
	if err := a.db.Preload("Variant").Preload("Variant.Product").Where("user_id = ?", user.ID).Order("id").Find(&items).Error; err != nil {
		writeError(w, http.StatusInternalServerError, "Could not load your bag")
		return
	}
	response := make([]cartLineResponse, 0, len(items))
	for _, item := range items {
		response = append(response, cartLineResponse{ID: item.ID, VariantID: item.VariantID, Size: item.Variant.Size, Quantity: item.Quantity, Product: toProductResponse(item.Variant.Product)})
	}
	writeJSON(w, http.StatusOK, map[string]any{"items": response})
}

func (a *app) addCartItem(w http.ResponseWriter, r *http.Request) {
	user, ok := a.requireUser(w, r)
	if !ok {
		return
	}
	var input struct {
		VariantID uint `json:"variantId"`
		Quantity  int  `json:"quantity"`
	}
	if !decodeJSON(w, r, &input) {
		return
	}
	if input.VariantID == 0 || input.Quantity < 1 || input.Quantity > 20 {
		writeError(w, http.StatusBadRequest, "Choose a valid size and quantity")
		return
	}
	var variant ProductVariant
	if err := a.db.Joins("JOIN products ON products.id = product_variants.product_id").Where("product_variants.id = ? AND products.is_active = ?", input.VariantID, true).First(&variant).Error; err != nil {
		writeError(w, http.StatusNotFound, "This size is not available")
		return
	}
	var item CartItem
	err := a.db.Where("user_id = ? AND variant_id = ?", user.ID, variant.ID).First(&item).Error
	if err == nil {
		newQuantity := item.Quantity + input.Quantity
		if newQuantity > variant.Stock || newQuantity > 20 {
			writeError(w, http.StatusConflict, "There is not enough stock for that quantity")
			return
		}
		item.Quantity = newQuantity
		if err := a.db.Save(&item).Error; err != nil {
			writeError(w, http.StatusInternalServerError, "Could not update your bag")
			return
		}
	} else if errors.Is(err, gorm.ErrRecordNotFound) {
		if input.Quantity > variant.Stock {
			writeError(w, http.StatusConflict, "This size is currently out of stock")
			return
		}
		item = CartItem{UserID: user.ID, VariantID: variant.ID, Quantity: input.Quantity}
		if err := a.db.Create(&item).Error; err != nil {
			writeError(w, http.StatusInternalServerError, "Could not add this item to your bag")
			return
		}
	} else {
		writeError(w, http.StatusInternalServerError, "Could not update your bag")
		return
	}
	a.getCart(w, r)
}

func (a *app) updateCartItem(w http.ResponseWriter, r *http.Request) {
	user, ok := a.requireUser(w, r)
	if !ok {
		return
	}
	variantID, err := strconv.ParseUint(r.PathValue("variantID"), 10, 64)
	if err != nil || variantID == 0 {
		writeError(w, http.StatusBadRequest, "Invalid bag item")
		return
	}
	var input struct {
		Quantity int `json:"quantity"`
	}
	if !decodeJSON(w, r, &input) {
		return
	}
	if input.Quantity < 1 || input.Quantity > 20 {
		writeError(w, http.StatusBadRequest, "Quantity must be between 1 and 20")
		return
	}
	var item CartItem
	if err := a.db.Joins("JOIN product_variants ON product_variants.id = cart_items.variant_id").Where("cart_items.user_id = ? AND cart_items.variant_id = ? AND product_variants.stock >= ?", user.ID, variantID, input.Quantity).First(&item).Error; err != nil {
		writeError(w, http.StatusConflict, "This bag item or requested stock is unavailable")
		return
	}
	item.Quantity = input.Quantity
	if err := a.db.Save(&item).Error; err != nil {
		writeError(w, http.StatusInternalServerError, "Could not update your bag")
		return
	}
	a.getCart(w, r)
}

func (a *app) removeCartItem(w http.ResponseWriter, r *http.Request) {
	user, ok := a.requireUser(w, r)
	if !ok {
		return
	}
	variantID, err := strconv.ParseUint(r.PathValue("variantID"), 10, 64)
	if err != nil || variantID == 0 {
		writeError(w, http.StatusBadRequest, "Invalid bag item")
		return
	}
	if err := a.db.Where("user_id = ? AND variant_id = ?", user.ID, variantID).Delete(&CartItem{}).Error; err != nil {
		writeError(w, http.StatusInternalServerError, "Could not remove this item")
		return
	}
	a.getCart(w, r)
}

func (a *app) getSaved(w http.ResponseWriter, r *http.Request) {
	user, ok := a.requireUser(w, r)
	if !ok {
		return
	}
	var items []SavedItem
	if err := a.db.Where("user_id = ?", user.ID).Find(&items).Error; err != nil {
		writeError(w, http.StatusInternalServerError, "Could not load saved pieces")
		return
	}
	ids := make([]uint, 0, len(items))
	for _, item := range items {
		ids = append(ids, item.ProductID)
	}
	writeJSON(w, http.StatusOK, map[string]any{"productIds": ids})
}

func (a *app) saveProduct(w http.ResponseWriter, r *http.Request) {
	user, ok := a.requireUser(w, r)
	if !ok {
		return
	}
	productID, err := strconv.ParseUint(r.PathValue("productID"), 10, 64)
	if err != nil || productID == 0 {
		writeError(w, http.StatusBadRequest, "Invalid product")
		return
	}
	var product Product
	if err := a.db.Where("id = ? AND is_active = ?", productID, true).First(&product).Error; err != nil {
		writeError(w, http.StatusNotFound, "Product was not found")
		return
	}
	item := SavedItem{UserID: user.ID, ProductID: uint(productID)}
	if err := a.db.Where("user_id = ? AND product_id = ?", user.ID, productID).FirstOrCreate(&item).Error; err != nil {
		writeError(w, http.StatusInternalServerError, "Could not save this piece")
		return
	}
	w.WriteHeader(http.StatusNoContent)
}

func (a *app) unsaveProduct(w http.ResponseWriter, r *http.Request) {
	user, ok := a.requireUser(w, r)
	if !ok {
		return
	}
	productID, err := strconv.ParseUint(r.PathValue("productID"), 10, 64)
	if err != nil || productID == 0 {
		writeError(w, http.StatusBadRequest, "Invalid product")
		return
	}
	if err := a.db.Where("user_id = ? AND product_id = ?", user.ID, productID).Delete(&SavedItem{}).Error; err != nil {
		writeError(w, http.StatusInternalServerError, "Could not remove this saved piece")
		return
	}
	w.WriteHeader(http.StatusNoContent)
}

func (a *app) subscribeNewsletter(w http.ResponseWriter, r *http.Request) {
	var input struct {
		Email string `json:"email"`
	}
	if !decodeJSON(w, r, &input) {
		return
	}
	input.Email = strings.ToLower(strings.TrimSpace(input.Email))
	if !validEmail(input.Email) {
		writeError(w, http.StatusBadRequest, "Enter a valid email address")
		return
	}
	result := a.db.Where("email = ?", input.Email).FirstOrCreate(&NewsletterSubscriber{Email: input.Email})
	if result.Error != nil {
		writeError(w, http.StatusInternalServerError, "Could not save your signup")
		return
	}
	w.WriteHeader(http.StatusNoContent)
}

func (a *app) createSession(w http.ResponseWriter, user User) error {
	bytes := make([]byte, 32)
	if _, err := rand.Read(bytes); err != nil {
		return err
	}
	token := hex.EncodeToString(bytes)
	session := Session{TokenHash: hashToken(token), UserID: user.ID, ExpiresAt: time.Now().Add(sessionDuration)}
	if err := a.db.Create(&session).Error; err != nil {
		return err
	}
	http.SetCookie(w, &http.Cookie{
		Name: sessionCookieName, Value: token, Path: "/", HttpOnly: true, Secure: a.production,
		SameSite: func() http.SameSite { if a.production { return http.SameSiteNoneMode }; return http.SameSiteLaxMode }(), Expires: session.ExpiresAt, MaxAge: int(sessionDuration.Seconds()),
	})
	return nil
}

func (a *app) currentUser(r *http.Request) (User, bool) {
	cookie, err := r.Cookie(sessionCookieName)
	if err != nil || cookie.Value == "" {
		return User{}, false
	}
	var session Session
	err = a.db.Where("token_hash = ? AND expires_at > ?", hashToken(cookie.Value), time.Now()).First(&session).Error
	if err != nil {
		return User{}, false
	}
	var user User
	if err := a.db.First(&user, session.UserID).Error; err != nil {
		return User{}, false
	}
	if user.IsSuspended {
		return User{}, false
	}
	return user, true
}

func (a *app) loginAllowed(ip string) bool {
	a.loginMu.Lock()
	defer a.loginMu.Unlock()
	now := time.Now()
	recent := make([]time.Time, 0, 5)
	for _, attempt := range a.loginFailures[ip] {
		if now.Sub(attempt) < 15*time.Minute {
			recent = append(recent, attempt)
		}
	}
	a.loginFailures[ip] = recent
	return len(recent) < 5
}
func (a *app) noteLoginFailure(ip string) {
	a.loginMu.Lock()
	defer a.loginMu.Unlock()
	a.loginFailures[ip] = append(a.loginFailures[ip], time.Now())
}
func (a *app) clearLoginFailures(ip string) {
	a.loginMu.Lock()
	defer a.loginMu.Unlock()
	delete(a.loginFailures, ip)
}

func (a *app) requireUser(w http.ResponseWriter, r *http.Request) (User, bool) {
	user, ok := a.currentUser(r)
	if !ok {
		writeError(w, http.StatusUnauthorized, "Sign in to continue")
		return User{}, false
	}
	return user, true
}

func toProductResponse(product Product) productResponse {
	response := productResponse{ID: product.ID, Slug: product.Slug, Name: product.Name, Category: product.Category, Type: product.Type, Description: product.Description, PricePaise: product.PricePaise, Tag: product.Tag, IsNew: product.IsNew, Image: product.Image, Alt: product.Alt, Colors: product.Colors, Sizes: make([]sizeResponse, 0, len(product.Variants))}
	for _, variant := range product.Variants {
		response.Sizes = append(response.Sizes, sizeResponse{ID: variant.ID, Size: variant.Size, SKU: variant.SKU, Stock: variant.Stock})
	}
	return response
}

func decodeJSON(w http.ResponseWriter, r *http.Request, target any) bool {
	r.Body = http.MaxBytesReader(w, r.Body, 1<<20)
	decoder := json.NewDecoder(r.Body)
	decoder.DisallowUnknownFields()
	if err := decoder.Decode(target); err != nil {
		writeError(w, http.StatusBadRequest, "Invalid request data")
		return false
	}
	if err := decoder.Decode(&struct{}{}); !errors.Is(err, io.EOF) {
		writeError(w, http.StatusBadRequest, "Request must contain one JSON object")
		return false
	}
	return true
}

func validEmail(value string) bool {
	if len(value) > 254 {
		return false
	}
	parsed, err := mail.ParseAddress(value)
	return err == nil && parsed.Address == value
}

func isUniqueConflict(err error) bool {
	return strings.Contains(strings.ToLower(err.Error()), "duplicate key") || strings.Contains(strings.ToLower(err.Error()), "unique constraint")
}

func hashToken(token string) string {
	hash := sha256.Sum256([]byte(token))
	return hex.EncodeToString(hash[:])
}

func env(name, fallback string) string {
	if value := os.Getenv(name); value != "" {
		return value
	}
	return fallback
}

func writeError(w http.ResponseWriter, status int, message string) {
	writeJSON(w, status, apiError{Error: message})
}

func writeJSON(w http.ResponseWriter, status int, value any) {
	w.Header().Set("Content-Type", "application/json; charset=utf-8")
	w.WriteHeader(status)
	_ = json.NewEncoder(w).Encode(value)
}
