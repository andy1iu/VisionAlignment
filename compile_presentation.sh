#!/bin/bash

# Ford Vision Alignment Presentation Compilation Script
# This script compiles the LaTeX presentation to PDF

echo "🚗 Compiling Ford Vision Alignment Presentation..."

# Check if pdflatex is available
if ! command -v pdflatex &> /dev/null; then
    echo "❌ Error: pdflatex is not installed. Please install a LaTeX distribution like TeX Live or MiKTeX."
    exit 1
fi

# Compile the presentation
echo "📄 Compiling LaTeX to PDF..."
pdflatex -interaction=nonstopmode ford_vision_alignment_presentation.tex

# Check if compilation was successful
if [ $? -eq 0 ]; then
    echo "✅ Presentation compiled successfully!"
    echo "📁 Output file: ford_vision_alignment_presentation.pdf"
    
    # Clean up auxiliary files
    echo "🧹 Cleaning up auxiliary files..."
    rm -f *.aux *.log *.nav *.out *.snm *.toc *.vrb
    
    echo "🎉 Ready for presentation!"
else
    echo "❌ Compilation failed. Check the error messages above."
    exit 1
fi
