#!/bin/bash

# DataBridge Token Update Script
echo "🔑 DataBridge Databricks Token Update"
echo "====================================="
echo ""

# Check if .env file exists
if [ ! -f .env ]; then
    echo "❌ .env file not found. Please run ./setup-env.sh first."
    exit 1
fi

echo "📋 Current token status:"
if grep -q "DATABRICKS_TOKEN=your-databricks-token" .env; then
    echo "   ⚠️  Placeholder token detected (needs to be updated)"
else
    echo "   ✅ Token appears to be configured"
fi

echo ""
echo "🔧 To update your Databricks token:"
echo "1. Go to your Databricks workspace: https://416411475796958.8.gcp.databricks.com"
echo "2. Click your profile → User Settings → Developer → Access Tokens"
echo "3. Generate a new token"
echo "4. Copy the token"
echo "5. Run this command:"
echo ""
echo "   sed -i '' 's/DATABRICKS_TOKEN=your-databricks-token/DATABRICKS_TOKEN=YOUR_ACTUAL_TOKEN_HERE/' .env"
echo ""
echo "   (Replace YOUR_ACTUAL_TOKEN_HERE with your real token)"
echo ""
echo "6. Restart the application: npm run dev"
echo ""

# Offer to update interactively
read -p "Do you want to enter your token now? (y/n): " -n 1 -r
echo
if [[ $REPLY =~ ^[Yy]$ ]]; then
    echo ""
    read -p "Enter your Databricks token: " -s token
    echo ""
    
    if [ -n "$token" ]; then
        # Update the token in .env file
        sed -i '' "s/DATABRICKS_TOKEN=your-databricks-token/DATABRICKS_TOKEN=$token/" .env
        echo "✅ Token updated successfully!"
        echo "🔄 Please restart the application with: npm run dev"
    else
        echo "❌ No token provided. Please try again."
    fi
else
    echo "ℹ️  You can update the token manually later using the command above."
fi
