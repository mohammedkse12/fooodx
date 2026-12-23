"""SQLAlchemy models mirroring ``database/schema.sql``.

The existing routes still use raw SQL; these models are the typed, ORM-facing
view of the same PostgreSQL schema and are ready for the API modules.
"""
from config import db


class BaseModel(db.Model):
    __abstract__ = True

    def to_dict(self):
        return {column.name: getattr(self, column.name) for column in self.__table__.columns}


class SchemaMigration(BaseModel):
    __tablename__ = "schema_migrations"

    version = db.Column(db.String, primary_key=True)
    applied_at = db.Column(db.DateTime(timezone=True), server_default=db.func.now())


class User(BaseModel):
    __tablename__ = "users"

    id = db.Column(db.Integer, primary_key=True)
    email = db.Column(db.String(255), nullable=False, unique=True)
    password = db.Column(db.String(255), nullable=False)
    role = db.Column(db.String(50), nullable=False)
    updated_at = db.Column(db.DateTime(timezone=True), server_default=db.func.now())
    created_at = db.Column(db.DateTime(timezone=True), server_default=db.func.now())
    username = db.Column(db.String(30), unique=True)
    phone = db.Column(db.String(20))

    __table_args__ = (
        db.CheckConstraint(
            "role IN ('Admin', 'merchant', 'Manufacturer')",
            name="users_role_check",
        ),
    )

    admin = db.relationship("Admin", back_populates="user", uselist=False, cascade="all, delete-orphan")
    manufacturer = db.relationship("Manufacturer", back_populates="user", uselist=False, cascade="all, delete-orphan")
    merchant = db.relationship("Merchant", back_populates="user", uselist=False, cascade="all, delete-orphan")
    wallet = db.relationship("Wallet", back_populates="user", uselist=False, cascade="all, delete-orphan")
    notifications = db.relationship("Notification", back_populates="user", cascade="all, delete-orphan")


class Admin(BaseModel):
    __tablename__ = "admins"

    id = db.Column(
        db.Integer,
        db.ForeignKey("users.id", ondelete="CASCADE"),
        primary_key=True,
    )

    user = db.relationship("User", back_populates="admin")


class Manufacturer(BaseModel):
    __tablename__ = "manufacturers"

    id = db.Column(
        db.Integer,
        db.ForeignKey("users.id", ondelete="CASCADE"),
        primary_key=True,
    )
    commercial_register = db.Column(db.String(100))
    address = db.Column(db.String(200), nullable=False)
    have_cars = db.Column(db.Boolean, server_default=db.text("false"))
    factory_name = db.Column(db.String(100))
    bank_account_name = db.Column(db.String(100))
    bank_name = db.Column(db.String(100))
    account_number = db.Column(db.String(50))

    user = db.relationship("User", back_populates="manufacturer")
    products = db.relationship("Product", back_populates="manufacturer", cascade="all, delete-orphan")
    orders = db.relationship("Order", back_populates="manufacturer")


class Merchant(BaseModel):
    __tablename__ = "merchants"

    id = db.Column(
        db.Integer,
        db.ForeignKey("users.id", ondelete="CASCADE"),
        primary_key=True,
    )
    commercial_register = db.Column(db.String(100))
    shipping_address = db.Column(db.Text, nullable=False)
    nationa_num = db.Column(db.Integer, unique=True)

    user = db.relationship("User", back_populates="merchant")
    orders = db.relationship("Order", back_populates="merchant")
    reviews = db.relationship("ProductReview", back_populates="merchant", cascade="all, delete-orphan")


class Category(BaseModel):
    __tablename__ = "categories"

    id = db.Column(db.Integer, primary_key=True)
    name = db.Column(db.String(100), nullable=False, unique=True)
    description = db.Column(db.String(200))

    products = db.relationship("Product", back_populates="category")


class Product(BaseModel):
    __tablename__ = "products"

    id = db.Column(db.Integer, primary_key=True)
    category_id = db.Column(
        db.Integer,
        db.ForeignKey("categories.id", ondelete="SET NULL"),
    )
    manufacturer_id = db.Column(
        db.Integer,
        db.ForeignKey("manufacturers.id", ondelete="CASCADE"),
        nullable=False,
    )
    name = db.Column(db.String(100), nullable=False)
    description = db.Column(db.String(300))
    price = db.Column(db.Numeric(12, 2), nullable=False)
    created_at = db.Column(db.DateTime(timezone=True), server_default=db.func.now())
    updated_at = db.Column(db.DateTime(timezone=True), server_default=db.func.now())
    status = db.Column(db.String(60), server_default=db.text("'active'"))
    units_per_box = db.Column(db.Integer, nullable=False, server_default=db.text("1"))
    is_available = db.Column(db.Boolean, nullable=False, server_default=db.text("true"))

    __table_args__ = (
        db.CheckConstraint("price >= 0", name="products_price_check"),
        db.CheckConstraint(
            "status IN ('active', 'inactive')",
            name="products_status_check",
        ),
        db.CheckConstraint("units_per_box > 0", name="products_units_per_box_check"),
    )

    manufacturer = db.relationship("Manufacturer", back_populates="products")
    category = db.relationship("Category", back_populates="products")
    order_items = db.relationship("OrderItem", back_populates="product")
    reviews = db.relationship("ProductReview", back_populates="product", cascade="all, delete-orphan")
    images = db.relationship(
        "ProductImage",
        back_populates="product",
        cascade="all, delete-orphan",
        order_by="ProductImage.sort_order",
    )


class ProductImage(BaseModel):
    __tablename__ = "product_images"

    id = db.Column(db.Integer, primary_key=True)
    product_id = db.Column(
        db.Integer,
        db.ForeignKey("products.id", ondelete="CASCADE"),
        nullable=False,
    )
    image_url = db.Column(db.String(500), nullable=False)
    alt_text = db.Column(db.String(255))
    sort_order = db.Column(db.Integer, nullable=False, server_default=db.text("0"))
    is_primary = db.Column(db.Boolean, nullable=False, server_default=db.text("false"))
    created_at = db.Column(db.DateTime(timezone=True), server_default=db.func.now())

    __table_args__ = (
        db.CheckConstraint("sort_order >= 0", name="product_images_sort_order_check"),
        db.Index("product_images_product_id_idx", "product_id"),
    )

    product = db.relationship("Product", back_populates="images")


class Order(BaseModel):
    __tablename__ = "orders"

    id = db.Column(db.Integer, primary_key=True)
    merchant_id = db.Column(
        db.Integer,
        db.ForeignKey("merchants.id"),
        nullable=False,
    )
    manufacturer_id = db.Column(
        db.Integer,
        db.ForeignKey("manufacturers.id"),
        nullable=False,
    )
    total_amount = db.Column(db.Numeric(12, 2), nullable=False)
    order_date = db.Column(db.DateTime(timezone=True), server_default=db.func.now())
    status = db.Column(db.String(50), server_default=db.text("'pending'"))
    updated_at = db.Column(db.DateTime(timezone=True), server_default=db.func.now())
    payment_status = db.Column(db.String(50), nullable=False, server_default=db.text("'Pending'"))

    __table_args__ = (
        db.CheckConstraint("total_amount >= 0", name="orders_total_amount_check"),
        db.CheckConstraint(
            "status IN ('processing', 'cancelled', 'pending', 'completed')",
            name="orders_status_check",
        ),
        db.CheckConstraint(
            "payment_status IN ('Pending', 'Paid', 'Failed', 'Refunded')",
            name="orders_payment_status_check",
        ),
    )

    merchant = db.relationship("Merchant", back_populates="orders")
    manufacturer = db.relationship("Manufacturer", back_populates="orders")
    items = db.relationship("OrderItem", back_populates="order", cascade="all, delete-orphan")
    returns = db.relationship("Return", back_populates="order", cascade="all, delete-orphan")

    transactions = db.relationship("Transaction", back_populates="order")


class OrderItem(BaseModel):
    __tablename__ = "order_items"

    id = db.Column(db.Integer, primary_key=True)
    order_id = db.Column(
        db.Integer,
        db.ForeignKey("orders.id", ondelete="CASCADE"),
        nullable=False,
    )
    product_id = db.Column(
        db.Integer,
        db.ForeignKey("products.id", ondelete="SET NULL"),
    )
    quantity = db.Column(db.Integer, nullable=False)
    price = db.Column(db.Numeric(12, 2), nullable=False)

    __table_args__ = (
        db.CheckConstraint("quantity > 0", name="order_items_quantity_check"),
        db.CheckConstraint("price >= 0", name="order_items_price_check"),
    )

    order = db.relationship("Order", back_populates="items")
    product = db.relationship("Product", back_populates="order_items")
    return_items = db.relationship(
        "ReturnItem",
        back_populates="order_item",
        cascade="all, delete-orphan",
    )


class ProductReview(BaseModel):
    __tablename__ = "product_reviews"

    id = db.Column(db.Integer, primary_key=True)
    product_id = db.Column(
        db.Integer,
        db.ForeignKey("products.id", ondelete="CASCADE"),
        nullable=False,
    )
    merchant_id = db.Column(
        db.Integer,
        db.ForeignKey("merchants.id", ondelete="CASCADE"),
        nullable=False,
    )
    rating = db.Column(db.Integer)
    comment = db.Column(db.Text)
    created_at = db.Column(db.DateTime(timezone=True), server_default=db.func.now())

    __table_args__ = (
        db.CheckConstraint("rating >= 1 AND rating <= 5", name="product_reviews_rating_check"),
        db.UniqueConstraint("product_id", "merchant_id", name="product_reviews_product_id_merchant_id_key"),
    )

    product = db.relationship("Product", back_populates="reviews")
    merchant = db.relationship("Merchant", back_populates="reviews")


class Return(BaseModel):
    __tablename__ = "returns"

    id = db.Column(db.Integer, primary_key=True)
    order_id = db.Column(
        db.Integer,
        db.ForeignKey("orders.id", ondelete="CASCADE"),
        nullable=False,
    )
    reason = db.Column(db.Text, nullable=False)
    status = db.Column(db.String(50))
    return_date = db.Column(db.DateTime(timezone=True), server_default=db.func.now())

    __table_args__ = (
        db.CheckConstraint(
            "status IN ('processing', 'cancelled', 'pending', 'completed')",
            name="returns_status_check",
        ),
    )

    order = db.relationship("Order", back_populates="returns")
    items = db.relationship("ReturnItem", back_populates="return_record", cascade="all, delete-orphan")
    transactions = db.relationship("Transaction", back_populates="return_record")


class ReturnItem(BaseModel):
    __tablename__ = "return_items"

    id = db.Column(db.Integer, primary_key=True)
    return_id = db.Column(
        db.Integer,
        db.ForeignKey("returns.id", ondelete="CASCADE"),
        nullable=False,
    )
    order_item_id = db.Column(
        db.Integer,
        db.ForeignKey("order_items.id", ondelete="CASCADE"),
        nullable=False,
    )
    quantity = db.Column(db.Integer, nullable=False)

    __table_args__ = (
        db.CheckConstraint("quantity > 0", name="return_items_quantity_check"),
    )

    return_record = db.relationship("Return", back_populates="items")
    order_item = db.relationship("OrderItem", back_populates="return_items")


class Wallet(BaseModel):
    __tablename__ = "wallets"

    id = db.Column(db.Integer, primary_key=True)
    user_id = db.Column(
        db.Integer,
        db.ForeignKey("users.id", ondelete="CASCADE"),
        nullable=False,
        unique=True,
    )
    balance = db.Column(db.Numeric(12, 2), nullable=False, server_default=db.text("0.00"))
    frozen_balance = db.Column(db.Numeric(12, 2), nullable=False, server_default=db.text("0.00"))
    currency = db.Column(db.String(10), nullable=False, server_default=db.text("'SDG'"))
    updated_at = db.Column(db.DateTime(timezone=True), server_default=db.func.now())

    __table_args__ = (
        db.CheckConstraint("balance >= 0", name="wallets_balance_check"),
        db.CheckConstraint("frozen_balance >= 0", name="wallets_frozen_balance_check"),
    )

    user = db.relationship("User", back_populates="wallet")
    transactions = db.relationship("Transaction", back_populates="wallet", cascade="all, delete-orphan")


class Transaction(BaseModel):
    __tablename__ = "transactions"

    id = db.Column(db.Integer, primary_key=True)
    wallet_id = db.Column(
        db.Integer,
        db.ForeignKey("wallets.id", ondelete="CASCADE"),
        nullable=False,
    )
    amount = db.Column(db.Numeric(12, 2), nullable=False)
    order_id = db.Column(
        db.Integer,
        db.ForeignKey("orders.id", ondelete="SET NULL"),
    )
    return_id = db.Column(
        db.Integer,
        db.ForeignKey("returns.id", ondelete="SET NULL"),
    )
    transaction_type = db.Column(db.String(50), nullable=False)
    payment_method = db.Column(db.String(50))
    status = db.Column(db.String(50), nullable=False, server_default=db.text("'Pending'"))
    description = db.Column(db.Text)
    created_at = db.Column(db.DateTime(timezone=True), server_default=db.func.now())

    __table_args__ = (
        db.CheckConstraint("amount > 0", name="transactions_amount_check"),
        db.CheckConstraint(
            "transaction_type IN ('Deposit', 'Withdrawal', 'Payment', 'Refund')",
            name="transactions_transaction_type_check",
        ),
        db.CheckConstraint(
            "status IN ('Pending', 'Completed', 'Failed')",
            name="transactions_status_check",
        ),
    )

    wallet = db.relationship("Wallet", back_populates="transactions")
    order = db.relationship("Order", back_populates="transactions")
    return_record = db.relationship("Return", back_populates="transactions")


class TopupRequest(BaseModel):
    __tablename__ = "topup_requests"

    id = db.Column(db.Integer, primary_key=True)
    user_id = db.Column(
        db.Integer,
        db.ForeignKey("users.id", ondelete="CASCADE"),
        nullable=False,
    )
    amount = db.Column(db.Numeric(12, 2), nullable=False)
    reference = db.Column(db.String(80), nullable=False, unique=True)
    receipt_name = db.Column(db.String(255))
    receipt_url = db.Column(db.String(500))
    status = db.Column(db.String(20), nullable=False, server_default=db.text("'pending'"))
    reason = db.Column(db.Text)
    created_at = db.Column(db.DateTime(timezone=True), server_default=db.func.now())
    reviewed_at = db.Column(db.DateTime(timezone=True))

    __table_args__ = (
        db.CheckConstraint("amount > 0", name="topup_requests_amount_check"),
        db.CheckConstraint(
            "status IN ('pending', 'approved', 'rejected')",
            name="topup_requests_status_check",
        ),
    )


class WithdrawalRequest(BaseModel):
    __tablename__ = "withdrawal_requests"

    id = db.Column(db.Integer, primary_key=True)
    manufacturer_id = db.Column(
        db.Integer,
        db.ForeignKey("manufacturers.id", ondelete="CASCADE"),
        nullable=False,
    )
    amount = db.Column(db.Numeric(12, 2), nullable=False)
    note = db.Column(db.String(300))
    status = db.Column(db.String(20), nullable=False, server_default=db.text("'pending'"))
    reason = db.Column(db.Text)
    created_at = db.Column(db.DateTime(timezone=True), server_default=db.func.now())
    reviewed_at = db.Column(db.DateTime(timezone=True))

    __table_args__ = (
        db.CheckConstraint("amount > 0", name="withdrawal_requests_amount_check"),
        db.CheckConstraint(
            "status IN ('pending', 'approved', 'rejected')",
            name="withdrawal_requests_status_check",
        ),
    )


class Debt(BaseModel):
    __tablename__ = "debts"

    id = db.Column(db.Integer, primary_key=True)
    order_id = db.Column(
        db.Integer,
        db.ForeignKey("orders.id", ondelete="CASCADE"),
        nullable=False,
    )
    merchant_id = db.Column(
        db.Integer,
        db.ForeignKey("merchants.id", ondelete="CASCADE"),
        nullable=False,
    )
    manufacturer_id = db.Column(
        db.Integer,
        db.ForeignKey("manufacturers.id"),
        nullable=False,
    )
    amount = db.Column(db.Numeric(12, 2), nullable=False)
    due_date = db.Column(db.DateTime(timezone=True))
    created_at = db.Column(db.DateTime(timezone=True), server_default=db.func.now())
    paid_at = db.Column(db.DateTime(timezone=True))

    __table_args__ = (
        db.CheckConstraint("amount > 0", name="debts_amount_check"),
    )


class Notification(BaseModel):
    __tablename__ = "notifications"

    id = db.Column(db.Integer, primary_key=True)
    user_id = db.Column(
        db.Integer,
        db.ForeignKey("users.id", ondelete="CASCADE"),
        nullable=False,
    )
    type = db.Column(db.String(50), nullable=False)
    title = db.Column(db.String(255), nullable=False)
    message = db.Column(db.Text, nullable=False)
    is_read = db.Column(db.Boolean, server_default=db.text("false"))
    created_at = db.Column(db.DateTime(timezone=True), server_default=db.func.now())

    user = db.relationship("User", back_populates="notifications")


__all__ = [
    "Admin",
    "Category",
    "Manufacturer",
    "Debt",
    "Merchant",
    "Notification",
    "Order",
    "OrderItem",
    "Product",
    "ProductImage",
    "ProductReview",
    "Return",
    "ReturnItem",
    "SchemaMigration",
    "TopupRequest",
    "Transaction",
    "User",
    "Wallet",
    "WithdrawalRequest",
]
