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
            "role IN ('Admin', 'retailer', 'Manufacturer')",
            name="users_role_check",
        ),
    )

    admin = db.relationship("Admin", back_populates="user", uselist=False, cascade="all, delete-orphan")
    manufacturer = db.relationship("Manufacturer", back_populates="user", uselist=False, cascade="all, delete-orphan")
    retailer = db.relationship("Retailer", back_populates="user", uselist=False, cascade="all, delete-orphan")
    wallet = db.relationship("Wallet", back_populates="user", uselist=False, cascade="all, delete-orphan")
    notifications = db.relationship("Notification", back_populates="user", cascade="all, delete-orphan")


class Admin(BaseModel):
    __tablename__ = "admins"

    id = db.Column(db.Integer, primary_key=True)
    user_id = db.Column(
        db.Integer,
        db.ForeignKey("users.id", ondelete="CASCADE"),
        nullable=False,
        unique=True,
    )

    user = db.relationship("User", back_populates="admin")


class Manufacturer(BaseModel):
    __tablename__ = "manufacturers"

    id = db.Column(db.Integer, primary_key=True)
    user_id = db.Column(
        db.Integer,
        db.ForeignKey("users.id", ondelete="CASCADE"),
        nullable=False,
        unique=True,
    )
    commercial_register = db.Column(db.String(100))
    address = db.Column(db.String(200), nullable=False)
    have_cars = db.Column(db.Boolean, server_default=db.text("false"))
    factory_name = db.Column(db.String(100))

    user = db.relationship("User", back_populates="manufacturer")
    products = db.relationship("Product", back_populates="manufacturer", cascade="all, delete-orphan")
    orders = db.relationship("Order", back_populates="manufacturer")
    warehouses = db.relationship(
        "ManufacturerWarehouse",
        back_populates="manufacturer",
        cascade="all, delete-orphan",
    )


class Retailer(BaseModel):
    __tablename__ = "retailers"

    id = db.Column(db.Integer, primary_key=True)
    user_id = db.Column(
        db.Integer,
        db.ForeignKey("users.id", ondelete="CASCADE"),
        nullable=False,
        unique=True,
    )
    commercial_register = db.Column(db.String(100))
    shipping_address = db.Column(db.Text, nullable=False)
    nationa_num = db.Column(db.Integer, unique=True)

    user = db.relationship("User", back_populates="retailer")
    orders = db.relationship("Order", back_populates="retailer")
    reviews = db.relationship("ProductReview", back_populates="retailer", cascade="all, delete-orphan")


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

    __table_args__ = (
        db.CheckConstraint("price >= 0", name="products_price_check"),
        db.CheckConstraint(
            "status IN ('active', 'inactive')",
            name="products_status_check",
        ),
    )

    manufacturer = db.relationship("Manufacturer", back_populates="products")
    category = db.relationship("Category", back_populates="products")
    order_items = db.relationship("OrderItem", back_populates="product")
    reviews = db.relationship("ProductReview", back_populates="product", cascade="all, delete-orphan")
    warehouse_products = db.relationship(
        "WarehouseProduct",
        back_populates="product",
        cascade="all, delete-orphan",
    )


class Order(BaseModel):
    __tablename__ = "orders"

    id = db.Column(db.Integer, primary_key=True)
    retail_id = db.Column(
        db.Integer,
        db.ForeignKey("retailers.id"),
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

    retailer = db.relationship("Retailer", back_populates="orders")
    manufacturer = db.relationship("Manufacturer", back_populates="orders")
    items = db.relationship("OrderItem", back_populates="order", cascade="all, delete-orphan")
    returns = db.relationship("Return", back_populates="order", cascade="all, delete-orphan")
    shipments = db.relationship("Shipment", back_populates="order", cascade="all, delete-orphan")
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
    retail_id = db.Column(
        db.Integer,
        db.ForeignKey("retailers.id", ondelete="CASCADE"),
        nullable=False,
    )
    rating = db.Column(db.Integer)
    comment = db.Column(db.Text)
    created_at = db.Column(db.DateTime(timezone=True), server_default=db.func.now())

    __table_args__ = (
        db.CheckConstraint("rating >= 1 AND rating <= 5", name="product_reviews_rating_check"),
        db.UniqueConstraint("product_id", "retail_id", name="product_reviews_product_id_retail_id_key"),
    )

    product = db.relationship("Product", back_populates="reviews")
    retailer = db.relationship("Retailer", back_populates="reviews")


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


class DeliveryMethod(BaseModel):
    __tablename__ = "delivery_methods"

    id = db.Column(db.Integer, primary_key=True)
    name = db.Column(db.String(100), nullable=False, unique=True)

    shipments = db.relationship("Shipment", back_populates="delivery_method")


class ManufacturerWarehouse(BaseModel):
    __tablename__ = "manufacturer_warehouses"

    id = db.Column(db.Integer, primary_key=True)
    manufacturer_id = db.Column(
        db.Integer,
        db.ForeignKey("manufacturers.id", ondelete="CASCADE"),
        nullable=False,
    )
    name = db.Column(db.String(150), nullable=False)
    address = db.Column(db.String(200), nullable=False)

    manufacturer = db.relationship("Manufacturer", back_populates="warehouses")
    shipments = db.relationship("Shipment", back_populates="origin_warehouse")
    warehouse_products = db.relationship(
        "WarehouseProduct",
        back_populates="warehouse",
        cascade="all, delete-orphan",
    )


class WarehouseProduct(BaseModel):
    __tablename__ = "warehouse_products"

    id = db.Column(db.Integer, primary_key=True)
    warehouse_id = db.Column(
        db.Integer,
        db.ForeignKey("manufacturer_warehouses.id", ondelete="CASCADE"),
        nullable=False,
    )
    product_id = db.Column(
        db.Integer,
        db.ForeignKey("products.id", ondelete="CASCADE"),
        nullable=False,
    )
    quantity = db.Column(db.Integer, nullable=False, server_default=db.text("0"))

    __table_args__ = (
        db.CheckConstraint("quantity >= 0", name="warehouse_products_quantity_check"),
        db.UniqueConstraint(
            "warehouse_id",
            "product_id",
            name="warehouse_products_warehouse_id_product_id_key",
        ),
    )

    warehouse = db.relationship("ManufacturerWarehouse", back_populates="warehouse_products")
    product = db.relationship("Product", back_populates="warehouse_products")


class Shipment(BaseModel):
    __tablename__ = "shipments"

    id = db.Column(db.Integer, primary_key=True)
    order_id = db.Column(
        db.Integer,
        db.ForeignKey("orders.id", ondelete="CASCADE"),
        nullable=False,
    )
    delivery_method_id = db.Column(
        db.Integer,
        db.ForeignKey("delivery_methods.id", ondelete="SET NULL"),
    )
    origin_warehouse_id = db.Column(
        db.Integer,
        db.ForeignKey("manufacturer_warehouses.id", ondelete="SET NULL"),
    )
    tracking_number = db.Column(db.String(100), unique=True)
    fulfillment_status = db.Column(db.String(50), nullable=False, server_default=db.text("'Processing'"))
    updated_at = db.Column(db.DateTime(timezone=True), server_default=db.func.now())

    __table_args__ = (
        db.CheckConstraint(
            "fulfillment_status IN ('Processing', 'Shipped', 'Delivered', 'Cancelled')",
            name="shipments_fulfillment_status_check",
        ),
    )

    order = db.relationship("Order", back_populates="shipments")
    delivery_method = db.relationship("DeliveryMethod", back_populates="shipments")
    origin_warehouse = db.relationship("ManufacturerWarehouse", back_populates="shipments")
    logistics = db.relationship(
        "LogisticsDetail",
        back_populates="shipment",
        uselist=False,
        cascade="all, delete-orphan",
    )


class LogisticsDetail(BaseModel):
    __tablename__ = "logistics_details"

    shipment_id = db.Column(
        db.Integer,
        db.ForeignKey("shipments.id", ondelete="CASCADE"),
        primary_key=True,
    )
    vehicle_number = db.Column(db.String(255))
    driver_name = db.Column(db.String(255))
    driver_phone = db.Column(db.String(50))
    updated_at = db.Column(db.DateTime(timezone=True), server_default=db.func.now())

    shipment = db.relationship("Shipment", back_populates="logistics")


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
    "DeliveryMethod",
    "LogisticsDetail",
    "Manufacturer",
    "ManufacturerWarehouse",
    "Notification",
    "Order",
    "OrderItem",
    "Product",
    "ProductReview",
    "Retailer",
    "Return",
    "ReturnItem",
    "SchemaMigration",
    "Shipment",
    "Transaction",
    "User",
    "Wallet",
    "WarehouseProduct",
]
